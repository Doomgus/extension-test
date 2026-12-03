import { FAMILIES, TROPES, threshold, tierLabel } from "../shared/bonds";
import type { BackendToFrontend } from "../shared/protocol";
import type { Bond, LedgerSettings, ManualEdit, Note, NoteKind } from "../shared/types";

type StateMsg = Extract<BackendToFrontend, { type: "ledger:state" }>;

export type Tab = "bonds" | "notes" | "scene" | "more";
export const TABS: Tab[] = ["bonds", "notes", "scene", "more"];

export interface ViewUi {
  tab: Tab;
  filter: string;
  /** What is open for editing: "bond:<key>", "bond:new", "note:<id>", "note:new". */
  editing?: string | null;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const KIND: Record<NoteKind, { label: string; cls: string }> = {
  T: { label: "Threads", cls: "t" },
  R: { label: "Reminders", cls: "r" },
  D: { label: "Checks", cls: "d" },
};

/** Tone bucket for a BOND value; drives colour only. Pink is kept for rom pairs. */
export function tone(bond: number, rom = false): string {
  if (bond <= -6) return "hate";
  if (bond <= -2) return "cold";
  if (bond <= 1) return "neutral";
  if (rom && bond >= 9) return "rom";
  if (bond <= 4) return "cordial";
  if (bond <= 8) return "warm";
  if (bond <= 11) return "close";
  return "deep";
}

const HEX = /#[0-9a-f]{3,8}\b/i;

/** Speaker hexes from the palette registry, e.g. "MarCro=#4a90e2 Reg2 Sharp". */
function paletteColors(palette: Record<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [h, v] of Object.entries(palette)) {
    const m = HEX.exec(v);
    if (m) out.set(h, m[0]);
  }
  return out;
}

/** A row of cells; `on` decides which are lit. */
function cells(count: number, on: (i: number) => string): string {
  return Array.from({ length: count }, (_, i) => `<i class="${on(i)}"></i>`).join("");
}

/** BOND as 31 cells from -10 to +20, lit from 0 to the value. */
function bondCells(bond: number): string {
  return cells(31, (i) => {
    const v = i - 10;
    if (v === bond) return "cur";
    if (v === 0) return "zero";
    return (bond > 0 && v > 0 && v < bond) || (bond < 0 && v < 0 && v > bond) ? "on" : "";
  });
}

function row(cls: string, key: string, value: string, title = ""): string {
  return `<div class="lgr-row lgr-row--${cls}"${title ? ` title="${esc(title)}"` : ""}><span class="lgr-k">${key}</span><span class="lgr-v">${value}</span></div>`;
}

const editBtn = (target: string, label: string) =>
  `<button type="button" class="lgr-ico" data-act="edit" data-target="${esc(target)}" aria-label="${esc(label)}" title="Edit">✎</button>`;

function field(label: string, input: string, wide = false): string {
  return `<label class="lgr-field2${wide ? " lgr-field2--wide" : ""}"><span>${label}</span>${input}</label>`;
}

const num = (name: string, value: number, min: number, max: number) =>
  `<input type="number" name="${name}" value="${value}" min="${min}" max="${max}" step="1" required>`;
const text = (name: string, value: string, placeholder = "", extra = "") =>
  `<input type="text" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false"${extra}>`;

const TROPE_HINT = [...TROPES].join(" ");
const FAMILY_HINT = [...FAMILIES].join(" ");

/** Edit form for an existing bond, or a new one when `b` is null. */
function bondForm(b: Bond | null): string {
  const v = b ?? { a: "", b: "", tropesA: [], tropesB: [], bond: 0, sparks: 0, grudge: 0, rom: false, families: [], needsRepair: false };
  const names = b
    ? `<div class="lgr-pair"><span class="lgr-chip">${esc(b.a)}</span><span class="lgr-link" aria-hidden="true">⟷</span><span class="lgr-chip">${esc(b.b)}</span></div>`
    : `<div class="lgr-fields">${field("NAME A", text("a", "", "e.g. NarUzu", " required"))}${field("NAME B", text("b", "", "e.g. SakHar", " required"))}</div>`;
  return `
    <li class="lgr-card lgr-bond lgr-editing">
      <form class="lgr-form" data-form="bond"${b ? ` data-a="${esc(b.a)}" data-b="${esc(b.b)}" data-repair="${b.needsRepair ? 1 : 0}"` : ""}>
        <div class="lgr-form__title">${b ? "// EDIT BOND" : "// NEW BOND"}</div>
        ${names}
        <div class="lgr-fields lgr-fields--3">
          ${field("BOND", num("bond", v.bond, -10, 20))}
          ${field("SPARK", num("sparks", v.sparks, 0, 40))}
          ${field("GRUDGE", num("grudge", v.grudge, 0, 5))}
        </div>
        <div class="lgr-fields">
          ${field(b ? `${esc(b.a)} TROPES` : "A TROPES", text("tropesA", v.tropesA.join(", "), "tsun, yan"))}
          ${field(b ? `${esc(b.b)} TROPES` : "B TROPES", text("tropesB", v.tropesB.join(", "), "kuu"))}
        </div>
        <div class="lgr-fields">
          ${field("FAMILY", text("families", v.families.join(", "), "crew, pine"))}
          <div class="lgr-checks">
            <label><input type="checkbox" name="rom"${v.rom ? " checked" : ""}> ROM</label>
            ${b?.needsRepair ? `<label title="Untick after a sincere repair beat"><input type="checkbox" name="needsRepair" checked> NEEDS REPAIR</label>` : ""}
          </div>
        </div>
        <p class="lgr-hint">tropes: ${esc(TROPE_HINT)}<br>families: ${esc(FAMILY_HINT)}</p>
        <p class="lgr-form__err" role="alert" hidden></p>
        <div class="lgr-actions">
          <button type="submit" class="lgr-btn lgr-btn--primary">SAVE</button>
          <button type="button" class="lgr-btn" data-act="cancel">CANCEL</button>
          ${b ? `<span class="lgr-spacer"></span><button type="button" class="lgr-btn lgr-btn--danger" data-act="delete-bond">DELETE</button>` : ""}
        </div>
      </form>
    </li>`;
}

function bondCard(b: Bond, colors: Map<string, string>, ui: ViewUi, canEdit: boolean): string {
  if (canEdit && ui.editing === `bond:${b.key}`) return bondForm(b);
  const chip = (h: string, tropes: string[]) => {
    const c = colors.get(h);
    return `<span class="lgr-chip"${c ? ` style="--nm:${c}"` : ""}>${esc(h)}</span>${tropes.length ? `<span class="lgr-trope">${esc(tropes.join("·"))}</span>` : ""}`;
  };
  const t = threshold(b);
  const tier = tierLabel(b.bond, b.rom);
  const tags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">rom</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : "",
  ].join("");
  const search = `${b.a} ${b.b} ${b.tropesA.join(" ")} ${b.tropesB.join(" ")} ${b.families.join(" ")} ${tier}`.toLowerCase();
  return `
    <li class="lgr-card lgr-bond lgr-tone--${tone(b.bond, b.rom)}" data-search="${esc(search)}">
      <div class="lgr-head">
        <div class="lgr-pair">${chip(b.a, b.tropesA)}<span class="lgr-link" aria-hidden="true">⟷</span><span class="lgr-sr"> and </span>${chip(b.b, b.tropesB)}${tags ? `<span class="lgr-tags">${tags}</span>` : ""}</div>
        <div class="lgr-score"><b>${b.bond > 0 ? "+" : ""}${b.bond}</b><span>${esc(tier)}</span></div>
        ${canEdit ? editBtn(`bond:${b.key}`, `Edit ${b.a} and ${b.b}`) : ""}
      </div>
      <div class="lgr-grid">
        ${row("bond", "BOND", `<span class="lgr-cells lgr-cells--bond" role="meter" aria-label="BOND ${b.bond} on a scale of -10 to +20" aria-valuemin="-10" aria-valuemax="20" aria-valuenow="${b.bond}">${bondCells(b.bond)}</span>`)}
        ${row("spark", "SPARK", `<span class="lgr-cells">${cells(Math.max(t, b.sparks), (i) => (i < b.sparks ? "on" : ""))}</span><span class="lgr-num">${b.sparks}/${t}</span>`, "Sparks toward the next BOND point")}
        ${row("grudge", "GRUDGE", `<span class="lgr-cells">${cells(5, (i) => (i < b.grudge ? "on" : ""))}</span><span class="lgr-num">${b.grudge}/5</span>`, "Grudge (5 = BOND −1)")}
      </div>
    </li>`;
}

function section(title: string, count: number | null, body: string): string {
  return `<h3 class="lgr-h">${esc(title)}${count === null ? "" : ` <span class="lgr-count">${count}</span>`}</h3>${body}`;
}

function bondsTab(msg: StateMsg, ui: ViewUi, canEdit: boolean): string {
  const bonds = [...msg.state.bonds].sort((x, y) => y.bond - x.bond || y.sparks - x.sparks);
  const colors = paletteColors(msg.state.palette);
  const adding = canEdit && ui.editing === "bond:new";
  const toolbar = `<div class="lgr-toolbar">
      ${bonds.length ? `<input class="lgr-filter" type="search" data-filter placeholder="filter: name, trope, tier" aria-label="Filter bonds" value="${esc(ui.filter)}">` : `<span class="lgr-spacer"></span>`}
      ${canEdit && !adding ? `<button type="button" class="lgr-btn" data-act="edit" data-target="bond:new">+ NEW BOND</button>` : ""}
    </div>`;
  if (!bonds.length && !adding) return `${toolbar}<p class="lgr-empty">No bonds yet. They appear once a reply writes a 💚 block or a B line.</p>`;
  return `${toolbar}
    <ul class="lgr-list">${adding ? bondForm(null) : ""}${bonds.map((b) => bondCard(b, colors, ui, canEdit)).join("")}</ul>
    <p class="lgr-empty lgr-nomatch" hidden>No bonds match.</p>`;
}

function noteForm(n: Note | null): string {
  const kinds = (["T", "R", "D"] as NoteKind[])
    .map((k) => `<option value="${k}">${k === "D" ? "Debug check" : KIND[k].label.replace(/s$/, "")}</option>`).join("");
  return `
    <form class="lgr-form lgr-form--note" data-form="note"${n ? ` data-id="${esc(n.id)}"` : ""}>
      ${n ? `<div class="lgr-form__title">// EDIT ${esc(n.id)}</div>` : `<div class="lgr-fields">${field("TYPE", `<select name="kind">${kinds}</select>`, true)}</div>`}
      <textarea name="text" rows="3" required placeholder="One or two crisp sentences. Handles only (NarUzu, Tsun).">${esc(n?.text ?? "")}</textarea>
      <p class="lgr-form__err" role="alert" hidden></p>
      <div class="lgr-actions">
        <button type="submit" class="lgr-btn lgr-btn--primary">SAVE</button>
        <button type="button" class="lgr-btn" data-act="cancel">CANCEL</button>
        ${n ? `<span class="lgr-spacer"></span><button type="button" class="lgr-btn lgr-btn--danger" data-act="delete-note" data-id="${esc(n.id)}">DELETE</button>` : ""}
      </div>
    </form>`;
}

function notesTab(msg: StateMsg, ui: ViewUi, canEdit: boolean): string {
  const s = msg.state;
  const adding = canEdit && ui.editing === "note:new";
  const toolbar = canEdit
    ? `<div class="lgr-toolbar"><span class="lgr-spacer"></span>${adding ? "" : `<button type="button" class="lgr-btn" data-act="edit" data-target="note:new">+ NEW NOTE</button>`}</div>`
    : "";
  const add = adding ? `<div class="lgr-card lgr-editing">${noteForm(null)}</div>` : "";
  if (!s.notes.length) return `${toolbar}${add}${adding ? "" : `<p class="lgr-empty">The notebook is empty.</p>`}`;
  return toolbar + add + (["T", "R", "D"] as NoteKind[])
    .map((k) => {
      const list = s.notes.filter((n) => n.kind === k);
      if (!list.length) return "";
      return section(KIND[k].label, list.length,
        `<div class="lgr-card lgr-grid">${list.map((n) => canEdit && ui.editing === `note:${n.id}`
          ? noteForm(n)
          : row(`note lgr-row--${KIND[k].cls}`, esc(n.id), `<span class="lgr-note-text">${esc(n.text)}</span>${canEdit ? editBtn(`note:${n.id}`, `Edit ${n.id}`) : ""}`)).join("")}</div>`);
    })
    .join("");
}

function sceneTab(msg: StateMsg): string {
  const s = msg.state;
  const scene = Object.entries(s.scene);
  const palette = Object.entries(s.palette);
  const parts: string[] = [];
  if (scene.length)
    parts.push(section("Scene", null, `<div class="lgr-card lgr-grid">${scene.map(([k, v]) => row("scene", esc(k.toUpperCase()), esc(v))).join("")}</div>`));
  if (s.inventory.length)
    parts.push(section("Inventory", s.inventory.length, `<div class="lgr-tags">${s.inventory.map((i) => `<span class="lgr-tag lgr-tag--item">${esc(i)}</span>`).join("")}</div>`));
  if (palette.length)
    parts.push(section("Cast", palette.length, `<ul class="lgr-cast">${palette
      .map(([h, v]) => {
        const hex = HEX.exec(v)?.[0];
        const rest = hex ? v.replace(hex, "").trim() : v;
        return `<li><span class="lgr-chip"${hex ? ` style="--nm:${hex}"` : ""}>${esc(h)}</span><span class="lgr-dim">${esc(rest)}</span></li>`;
      })
      .join("")}</ul>`));
  return parts.join("") || `<p class="lgr-empty">No scene, inventory or cast recorded yet.</p>`;
}

function settingsForm(s: LedgerSettings): string {
  const check = (key: keyof LedgerSettings, label: string) =>
    `<label class="lgr-field"><span>${label}</span><input type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}></label>`;
  const num = (key: keyof LedgerSettings, label: string, min: number, max: number) =>
    `<label class="lgr-field"><span>${label}</span><input type="number" data-setting="${key}" min="${min}" max="${max}" value="${s[key]}"></label>`;
  return section("Settings", null, `<div class="lgr-card">
    ${check("hideInChat", "Hide tracker blocks in chat")}
    ${check("stripHistory", "Hide old tracker blocks from the AI")}
    ${num("keepRecentBlocks", "Keep blocks in the last N replies", 0, 20)}
    ${check("injectCurrentInfo", "Inject Current Info each turn")}
    ${num("injectDepth", "Inject depth (turns from end)", 0, 50)}
    ${check("includeSyntax", "Include delta syntax cheat sheet")}
    ${num("maxNotes", "Max notebook notes", 3, 60)}</div>`);
}

function editsList(edits: ManualEdit[]): string {
  if (!edits.length) return `<p class="lgr-empty">No manual edits. Use ✎ or + NEW on the Bonds and Notes tabs.</p>`;
  const when = (t: number) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return `<div class="lgr-card lgr-grid">${[...edits].reverse().map((e) => `
    <div class="lgr-row lgr-row--edit"><span class="lgr-k">${esc(when(e.at))}</span>
      <span class="lgr-v"><code class="lgr-code">${e.lines.map(esc).join("<br>")}</code>
      <button type="button" class="lgr-btn lgr-btn--sm" data-act="undo" data-id="${esc(e.id)}">UNDO</button></span></div>`).join("")}</div>`;
}

function moreTab(msg: StateMsg): string {
  const w = msg.state.warnings;
  return `${settingsForm(msg.settings)}
    ${section("Manual edits", msg.edits.length, editsList(msg.edits))}
    ${section("Audit", w.length, w.length
      ? `<div class="lgr-card lgr-grid">${w.slice(-30).reverse().map((x) => row("audit", "!", esc(x))).join("")}</div>`
      : `<p class="lgr-empty">Nothing odd so far.</p>`)}`;
}

export function renderEmpty(message: string): string {
  return `<div class="lgr"><p class="lgr-empty">${esc(message)}</p></div>`;
}

export function renderState(msg: StateMsg, ui: ViewUi): string {
  const s = msg.state;
  const atLatest = msg.turn === msg.totalTurns;
  const label: Record<Tab, string> = {
    bonds: `Bonds <span class="lgr-count">${s.bonds.length}</span>`,
    notes: `Notes <span class="lgr-count">${s.notes.length}</span>`,
    scene: `Scene`,
    more: `⚙︎`,
  };
  const canEdit = atLatest;
  const body = ui.tab === "bonds" ? bondsTab(msg, ui, canEdit) : ui.tab === "notes" ? notesTab(msg, ui, canEdit) : ui.tab === "scene" ? sceneTab(msg) : moreTab(msg);
  return `
    <div class="lgr">
      <div class="lgr-top">
        <div class="lgr-tabs" role="tablist" aria-label="Ledger sections">
          ${TABS.map((t) => `<button type="button" role="tab" class="lgr-tab" data-act="tab" data-tab="${t}" aria-selected="${t === ui.tab}"${t === "more" ? ` aria-label="Settings and audit"` : ""}>${label[t]}</button>`).join("")}
        </div>
        <nav class="lgr-stepper" aria-label="Ledger turn">
          <button type="button" data-act="prev" ${msg.turn <= 1 ? "disabled" : ""} aria-label="Previous turn">‹</button>
          <span class="lgr-turn">TURN <b>${msg.turn}</b><span class="lgr-dim">/${msg.totalTurns}</span></span>
          <button type="button" data-act="next" ${atLatest ? "disabled" : ""} aria-label="Next turn">›</button>
          <span class="lgr-spacer"></span>
          ${atLatest ? "" : `<button type="button" data-act="latest">LATEST</button>`}
          <button type="button" data-act="copy" title="Copy the Current Info block the AI receives">COPY INFO</button>
        </nav>
      </div>
      ${atLatest ? "" : `<p class="lgr-past">Viewing an earlier turn (read-only). The AI always gets the latest.</p>`}
      <div class="lgr-panel" role="tabpanel">${body}</div>
    </div>`;
}

/** Hide bond cards that don't match the filter text, without re-rendering. */
export function applyFilter(root: ParentNode, filter: string): void {
  const q = filter.trim().toLowerCase();
  let shown = 0;
  root.querySelectorAll<HTMLElement>(".lgr-bond").forEach((li) => {
    const hit = !q || (li.dataset.search ?? "").includes(q);
    li.hidden = !hit;
    if (hit) shown++;
  });
  const none = root.querySelector<HTMLElement>(".lgr-nomatch");
  if (none) none.hidden = shown > 0;
}

const MONO = `ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace`;

/*
 * Look: a sibling of the chat's "// NPC THOUGHTS" panel. Near-black
 * gradient, lavender accent, monospace, uppercase tracked labels, key/value
 * rows with coloured dots, and lit-cell meters.
 */
export const STYLES = `
.lgr-w{
  --bg:linear-gradient(180deg,#0f1118,#090a0f);--accent:#c792ea;--line:rgba(255,255,255,.07);--line-2:rgba(199,146,234,.18);
  --text:#e2e8f0;--text-2:#cbd5e1;--muted:#94a3b8;--dim:#64748b;--cell:rgba(255,255,255,.07);
  --t-hate:#ff5c7a;--t-cold:#ff8a7a;--t-neutral:#94a3b8;--t-cordial:#ffd166;--t-warm:#7ee787;--t-close:#6fd3ff;--t-deep:#c792ea;--t-rom:#ff6bb3;
  display:flex;flex-direction:column;height:100%;min-height:0;font-family:${MONO};font-size:12.5px;color:var(--text);
  background:var(--bg);border:1px solid var(--line-2);border-left:3px solid var(--accent);border-radius:8px;box-sizing:border-box;
  box-shadow:0 10px 34px rgba(0,0,0,.6),0 0 24px rgba(199,146,234,.08),inset 0 1px 0 rgba(255,255,255,.05)}
.lgr-w *,.lgr-w *::before,.lgr-w *::after{box-sizing:border-box}
@keyframes lgr-pulse{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.15);box-shadow:0 0 10px var(--accent)}}
.lgr-w__bar{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 14px;cursor:move;flex:none;background:rgba(199,146,234,.05);border-bottom:1px solid var(--line)}
.lgr-w__bar::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none;animation:lgr-pulse 2.4s ease-in-out infinite}
.lgr-w__title{flex:1;min-width:0;font-size:11px;font-weight:800;letter-spacing:.14em;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-w__title::before{content:"// ";color:var(--accent);font-weight:900}
.lgr-w__btn{font:inherit;font-weight:700;width:22px;height:22px;padding:0;border-radius:5px;color:var(--accent);background:rgba(199,146,234,.16);border:1px solid rgba(199,146,234,.4);cursor:pointer;flex:none}
.lgr-w__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(199,146,234,.35) transparent}
.lgr-pill{display:flex;align-items:center;gap:9px;font-family:${MONO};font-size:11px;font-weight:800;letter-spacing:.12em;width:100%;height:100%;padding:0 14px;cursor:pointer;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;color:#f8fafc;background:transparent;border:0;border-radius:inherit}
.lgr-pill::before{content:"";width:7px;height:7px;border-radius:50%;background:#c792ea;flex:none;animation:lgr-pulse 2.4s ease-in-out infinite}
.lgr-w button:focus-visible,.lgr-pill:focus-visible,.lgr input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
@media (prefers-reduced-motion:reduce){.lgr-w__bar::before,.lgr-pill::before{animation:none}}

.lgr{padding:0 12px 14px;line-height:1.5}
.lgr-top{position:sticky;top:0;z-index:2;margin:0 -12px;padding:10px 12px 8px;background:#0d0f15;border-bottom:1px solid var(--line)}
.lgr-tabs{display:flex;gap:4px}
.lgr-tab{font-family:${MONO};font-size:10.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;flex:1 1 auto;padding:6px 8px;border-radius:5px;
  border:1px solid var(--line);background:rgba(255,255,255,.025);color:var(--muted);cursor:pointer;white-space:nowrap;transition:all .18s}
.lgr-tab:hover{color:var(--text);border-color:rgba(199,146,234,.3)}
.lgr-tab[aria-selected=true]{color:var(--accent);background:rgba(199,146,234,.14);border-color:rgba(199,146,234,.45)}
.lgr-tab[data-tab=more]{flex:0 0 auto}
.lgr-count{font-weight:700;color:var(--dim);margin-left:4px;letter-spacing:0}
.lgr-tab[aria-selected=true] .lgr-count{color:rgba(199,146,234,.75)}
.lgr-stepper{display:flex;gap:4px;align-items:center;margin-top:8px}
.lgr-stepper button{font-family:${MONO};font-size:10px;font-weight:700;letter-spacing:.1em;padding:2px 8px;min-height:22px;border-radius:5px;
  border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);color:var(--muted);cursor:pointer}
.lgr-stepper button:hover:not(:disabled){color:var(--accent);border-color:rgba(199,146,234,.4)}
.lgr-stepper button:disabled{opacity:.3;cursor:default}
.lgr-turn{font-size:10px;font-weight:800;letter-spacing:.14em;color:var(--dim);padding:0 6px}
.lgr-turn b{color:var(--text);font-size:12px;letter-spacing:0}
.lgr-spacer{flex:1}
.lgr-past{margin:8px 0 0;font-size:11px;color:var(--t-cold)}
.lgr-dim{color:var(--dim)}
.lgr-empty{color:var(--dim);margin:0;padding:20px 4px;text-align:center}
.lgr-h{display:flex;align-items:center;gap:6px;margin:14px 0 6px;font-size:10.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#f8fafc}
.lgr-h::before{content:"//";color:var(--accent);font-weight:900}
.lgr-panel{padding-top:10px}
.lgr-panel>.lgr-h:first-child{margin-top:0}

.lgr-filter{width:100%;font-family:${MONO};font-size:11.5px;padding:6px 10px;margin-bottom:8px;border-radius:5px;border:1px solid var(--line);background:rgba(255,255,255,.025);color:var(--text)}
.lgr-filter::placeholder{color:var(--dim)}
.lgr-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.lgr-card{background:rgba(255,255,255,.025);border:1px solid var(--line);border-radius:7px;padding:8px 10px;transition:border-color .18s,background .18s}
.lgr-card:hover{background:rgba(255,255,255,.04);border-color:rgba(199,146,234,.3)}
.lgr-bond{--tone:var(--t-neutral);border-left:2px solid var(--tone)}
.lgr-bond[hidden]{display:none}
.lgr-tone--hate{--tone:var(--t-hate)}.lgr-tone--cold{--tone:var(--t-cold)}.lgr-tone--neutral{--tone:var(--t-neutral)}
.lgr-tone--cordial{--tone:var(--t-cordial)}.lgr-tone--warm{--tone:var(--t-warm)}.lgr-tone--close{--tone:var(--t-close)}
.lgr-tone--deep{--tone:var(--t-deep)}.lgr-tone--rom{--tone:var(--t-rom)}
.lgr-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,.06)}
.lgr-pair{display:flex;flex-wrap:wrap;align-items:center;gap:4px 5px;min-width:0}
.lgr-pair .lgr-tags{margin-left:4px}
.lgr-chip{--nm:#c792ea;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;line-height:1.2;padding:3px 8px;border-radius:99px;
  color:color-mix(in srgb,var(--nm) 55%,#fff);background:color-mix(in srgb,var(--nm) 16%,transparent);border:1px solid color-mix(in srgb,var(--nm) 45%,transparent)}
.lgr-trope{font-size:9.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--dim)}
.lgr-link{color:var(--dim);font-size:12px}
.lgr-score{flex:none;text-align:right;line-height:1.1}
.lgr-score b{display:block;font-size:17px;font-weight:800;color:var(--tone);text-shadow:0 0 12px color-mix(in srgb,var(--tone) 45%,transparent)}
.lgr-score span{font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.lgr-grid{display:flex;flex-direction:column;gap:2px}
.lgr-row{display:grid;grid-template-columns:5.6em 1fr;column-gap:10px;align-items:center;padding:2px 4px;border-radius:4px}
.lgr-row:hover{background:rgba(255,255,255,.03)}
.lgr-k{display:inline-flex;align-items:center;gap:5px;font-size:9.5px;font-weight:800;letter-spacing:.1em;color:var(--rc,var(--muted))}
.lgr-k::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--rc,var(--muted));flex:none}
.lgr-v{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;color:var(--text-2);overflow-wrap:anywhere}
.lgr-row--bond{--rc:var(--tone)}.lgr-row--spark{--rc:#ffd166}.lgr-row--grudge{--rc:#ff8a7a}.lgr-row--tags{--rc:var(--dim)}
.lgr-cells{display:flex;gap:2px;flex:1;min-width:0;max-width:150px}
.lgr-cells i{flex:1;height:7px;border-radius:1.5px;background:var(--cell)}
.lgr-cells--bond{max-width:none}
.lgr-cells--bond i{height:9px}
.lgr-cells--bond i.on{background:color-mix(in srgb,var(--tone) 70%,transparent)}
.lgr-cells--bond i.cur{background:var(--tone);box-shadow:0 0 8px var(--tone)}
.lgr-cells--bond i.zero{background:rgba(255,255,255,.28)}
.lgr-row--spark .lgr-cells i.on{background:#ffd166;box-shadow:0 0 6px rgba(255,209,102,.45)}
.lgr-row--grudge .lgr-cells i.on{background:#ff8a7a;box-shadow:0 0 6px rgba(255,138,122,.45)}
.lgr-num{font-size:10.5px;font-weight:700;color:var(--muted);min-width:3em}
.lgr-tags{display:flex;gap:4px;flex-wrap:wrap}
.lgr-tag{font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;padding:2px 7px;border-radius:4px;color:var(--muted);background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09)}
.lgr-tag--rom{color:var(--t-rom);border-color:color-mix(in srgb,var(--t-rom) 45%,transparent);background:color-mix(in srgb,var(--t-rom) 10%,transparent)}
.lgr-tag--warn{color:var(--t-cold);border-color:color-mix(in srgb,var(--t-cold) 45%,transparent)}
.lgr-tag--item{font-size:11px;letter-spacing:.02em;text-transform:none;color:var(--text-2)}

.lgr-row--note{align-items:baseline;padding:5px 4px}
.lgr-row--note .lgr-v{display:block;font-size:12px;line-height:1.55}
.lgr-row--t{--rc:#6fd3ff}.lgr-row--r{--rc:#c792ea}.lgr-row--d{--rc:#ffd166}
.lgr-row--scene{align-items:baseline;--rc:#6fd3ff}
.lgr-row--audit{align-items:baseline;--rc:#ff8a7a;grid-template-columns:1.6em 1fr}
.lgr-row--audit .lgr-v{display:block;font-size:11.5px}
.lgr-grid+.lgr-grid{margin-top:6px}
.lgr-cast{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
.lgr-cast li{display:flex;align-items:center;gap:6px;min-width:0}
.lgr-cast .lgr-dim{font-size:9.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.lgr-field{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 2px;font-size:11.5px;color:var(--text-2);border-bottom:1px solid rgba(255,255,255,.05)}
.lgr-field:last-child{border-bottom:0}
.lgr-field input[type=number]{width:4.5em;font-family:${MONO};font-size:11.5px;color:var(--text);background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:4px;padding:2px 5px}
.lgr-field input[type=checkbox]{width:15px;height:15px;accent-color:var(--accent)}
.lgr-toolbar{display:flex;align-items:center;gap:6px;margin-bottom:8px}
.lgr-toolbar .lgr-filter{flex:1;margin:0}
.lgr-btn{font-family:${MONO};font-size:10px;font-weight:800;letter-spacing:.12em;padding:4px 10px;min-height:26px;border-radius:5px;white-space:nowrap;
  border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);color:var(--muted);cursor:pointer;transition:all .15s}
.lgr-btn:hover{color:var(--accent);border-color:rgba(199,146,234,.4)}
.lgr-btn--primary{color:var(--accent);background:rgba(199,146,234,.16);border-color:rgba(199,146,234,.45)}
.lgr-btn--primary:hover{background:rgba(199,146,234,.26)}
.lgr-btn--danger:hover{color:#ff5c7a;border-color:rgba(255,92,122,.5);background:rgba(255,92,122,.08)}
.lgr-btn--sm{font-size:9px;padding:1px 7px;min-height:20px;margin-left:auto}
.lgr-ico{flex:none;width:22px;height:22px;padding:0;border-radius:5px;font-size:11px;line-height:1;color:var(--dim);background:transparent;border:1px solid transparent;cursor:pointer;opacity:.55;transition:all .15s}
.lgr-card:hover .lgr-ico,.lgr-row:hover .lgr-ico,.lgr-ico:focus-visible{opacity:1}
.lgr-ico:hover{color:var(--accent);border-color:rgba(199,146,234,.4);background:rgba(199,146,234,.1)}
.lgr-head .lgr-ico{margin-left:2px}
.lgr-row--note .lgr-v{display:flex;align-items:flex-start;gap:6px}
.lgr-note-text{flex:1;min-width:0}
.lgr-editing{border-color:rgba(199,146,234,.45);background:rgba(199,146,234,.05)}
.lgr-editing:hover{border-color:rgba(199,146,234,.45);background:rgba(199,146,234,.05)}
.lgr-form{display:flex;flex-direction:column;gap:8px}
.lgr-form--note{padding:4px 2px}
.lgr-form__title{font-size:10px;font-weight:800;letter-spacing:.14em;color:var(--accent)}
.lgr-fields{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.lgr-fields--3{grid-template-columns:1fr 1fr 1fr}
.lgr-field2{display:flex;flex-direction:column;gap:3px;min-width:0}
.lgr-field2--wide{grid-column:1/-1}
.lgr-field2>span{font-size:9px;font-weight:800;letter-spacing:.12em;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-form input[type=text],.lgr-form input[type=number],.lgr-form select,.lgr-form textarea{width:100%;font-family:${MONO};font-size:12px;color:var(--text);
  background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);border-radius:5px;padding:5px 7px}
.lgr-form textarea{resize:vertical;line-height:1.5;min-height:60px}
.lgr-form input:focus,.lgr-form select:focus,.lgr-form textarea:focus{outline:none;border-color:rgba(199,146,234,.6);box-shadow:0 0 0 2px rgba(199,146,234,.15)}
.lgr-checks{display:flex;flex-direction:column;justify-content:flex-end;gap:4px;font-size:10px;font-weight:800;letter-spacing:.1em;color:var(--muted)}
.lgr-checks label{display:flex;align-items:center;gap:6px;cursor:pointer}
.lgr-checks input{width:14px;height:14px;accent-color:var(--accent)}
.lgr-hint{margin:0;font-size:9.5px;line-height:1.5;color:var(--dim)}
.lgr-form__err{margin:0;font-size:11px;color:#ff8a7a}
.lgr-actions{display:flex;align-items:center;gap:6px}
.lgr-row--edit{align-items:baseline;--rc:var(--accent);grid-template-columns:7.2em 1fr}
.lgr-row--edit .lgr-k{font-weight:700;letter-spacing:.02em}
.lgr-code{font-family:${MONO};font-size:11px;color:var(--text-2);overflow-wrap:anywhere;flex:1;min-width:0}
.lgr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
