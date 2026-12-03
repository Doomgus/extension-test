import { threshold, tierLabel } from "../shared/bonds";
import type { BackendToFrontend } from "../shared/protocol";
import type { Bond, LedgerSettings, NoteKind } from "../shared/types";

type StateMsg = Extract<BackendToFrontend, { type: "ledger:state" }>;

export type Tab = "bonds" | "notes" | "scene" | "more";
export const TABS: Tab[] = ["bonds", "notes", "scene", "more"];

export interface ViewUi {
  tab: Tab;
  filter: string;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const KIND: Record<NoteKind, { label: string; cls: string }> = {
  T: { label: "Threads", cls: "t" },
  R: { label: "Reminders", cls: "r" },
  D: { label: "Checks", cls: "d" },
};

/** Tone bucket for a BOND value; drives colour only. */
export function tone(bond: number): string {
  if (bond <= -6) return "hate";
  if (bond <= -2) return "cold";
  if (bond <= 1) return "neutral";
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

const ZERO = (10 / 30) * 100;

function meter(b: Bond): string {
  const pct = ((b.bond + 10) / 30) * 100;
  const left = Math.min(pct, ZERO);
  const width = Math.abs(pct - ZERO);
  return `<div class="lgr-meter" role="meter" aria-label="BOND ${b.bond} of -10 to +20" aria-valuemin="-10" aria-valuemax="20" aria-valuenow="${b.bond}">
      <span class="lgr-meter__fill" style="left:${left.toFixed(1)}%;width:${Math.max(width, 1.2).toFixed(1)}%"></span>
      <span class="lgr-meter__zero"></span>
    </div>`;
}

function bondCard(b: Bond, colors: Map<string, string>): string {
  const name = (h: string, tropes: string[]) => {
    const c = colors.get(h);
    return `<span class="lgr-name"${c ? ` style="color:${c}"` : ""}>${esc(h)}</span>${tropes.length ? `<span class="lgr-trope">${esc(tropes.join(" · "))}</span>` : ""}`;
  };
  const t = threshold(b);
  const sparkPct = Math.min(100, Math.round((b.sparks / t) * 100));
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < b.grudge ? "on" : ""}"></i>`).join("");
  const tags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">♥ romance</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : "",
  ].join("");
  const search = `${b.a} ${b.b} ${b.tropesA.join(" ")} ${b.tropesB.join(" ")} ${b.families.join(" ")} ${tierLabel(b.bond, b.rom)}`.toLowerCase();
  return `
    <li class="lgr-bond lgr-tone--${tone(b.bond)}" data-search="${esc(search)}">
      <div class="lgr-bond__head">
        <div class="lgr-bond__pair">${name(b.a, b.tropesA)}<span class="lgr-arrow" aria-hidden="true">↔</span><span class="lgr-sr"> and </span>${name(b.b, b.tropesB)}</div>
        <div class="lgr-bond__score"><b>${b.bond > 0 ? "+" : ""}${b.bond}</b><span>${esc(tierLabel(b.bond, b.rom))}</span></div>
      </div>
      ${meter(b)}
      <div class="lgr-bond__stats">
        <span class="lgr-stat" title="Sparks toward the next BOND point">✦ <span class="lgr-bar"><span style="width:${sparkPct}%"></span></span> ${b.sparks}/${t}</span>
        <span class="lgr-stat" title="Grudge (5 = BOND −1)">⚡ <span class="lgr-pips">${pips}</span> ${b.grudge}</span>
        ${tags ? `<span class="lgr-tags lgr-tags--end">${tags}</span>` : ""}
      </div>
    </li>`;
}

function bondsTab(msg: StateMsg, ui: ViewUi): string {
  const bonds = [...msg.state.bonds].sort((x, y) => y.bond - x.bond || y.sparks - x.sparks);
  if (!bonds.length) return `<p class="lgr-empty">No bonds yet. They appear once a reply writes a 💚 block or a B line.</p>`;
  const colors = paletteColors(msg.state.palette);
  return `
    <input class="lgr-filter" type="search" data-filter placeholder="Filter by name, trope or tier…" aria-label="Filter bonds" value="${esc(ui.filter)}">
    <ul class="lgr-bonds">${bonds.map((b) => bondCard(b, colors)).join("")}</ul>
    <p class="lgr-empty lgr-nomatch" hidden>No bonds match.</p>`;
}

function notesTab(msg: StateMsg): string {
  const s = msg.state;
  if (!s.notes.length) return `<p class="lgr-empty">The notebook is empty.</p>`;
  return (["T", "R", "D"] as NoteKind[])
    .map((k) => {
      const list = s.notes.filter((n) => n.kind === k);
      if (!list.length) return "";
      return `<h3 class="lgr-h">${KIND[k].label} <span class="lgr-count">${list.length}</span></h3>
        <ul class="lgr-notes">${list.map((n) => `<li class="lgr-note lgr-note--${KIND[k].cls}"><span class="lgr-id">${esc(n.id)}</span><span>${esc(n.text)}</span></li>`).join("")}</ul>`;
    })
    .join("");
}

function sceneTab(msg: StateMsg): string {
  const s = msg.state;
  const scene = Object.entries(s.scene);
  const palette = Object.entries(s.palette);
  const parts: string[] = [];
  if (scene.length)
    parts.push(`<h3 class="lgr-h">Scene</h3><dl class="lgr-kv">${scene.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`);
  if (s.inventory.length)
    parts.push(`<h3 class="lgr-h">Inventory <span class="lgr-count">${s.inventory.length}</span></h3><div class="lgr-tags">${s.inventory.map((i) => `<span class="lgr-tag">${esc(i)}</span>`).join("")}</div>`);
  if (palette.length)
    parts.push(`<h3 class="lgr-h">Cast palette</h3><ul class="lgr-palette">${palette
      .map(([h, v]) => {
        const hex = HEX.exec(v)?.[0];
        const rest = hex ? v.replace(hex, "").trim() : v;
        return `<li>${hex ? `<span class="lgr-swatch" style="background:${hex}"></span>` : ""}<b${hex ? ` style="color:${hex}"` : ""}>${esc(h)}</b> <span class="lgr-dim">${esc(rest)}</span></li>`;
      })
      .join("")}</ul>`);
  return parts.join("") || `<p class="lgr-empty">No scene, inventory or palette recorded yet.</p>`;
}

function settingsForm(s: LedgerSettings): string {
  const check = (key: keyof LedgerSettings, label: string) =>
    `<label class="lgr-field"><span>${label}</span><input type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}></label>`;
  const num = (key: keyof LedgerSettings, label: string, min: number, max: number) =>
    `<label class="lgr-field"><span>${label}</span><input type="number" data-setting="${key}" min="${min}" max="${max}" value="${s[key]}"></label>`;
  return `
    <h3 class="lgr-h">Settings</h3>
    ${check("hideInChat", "Hide tracker blocks in chat")}
    ${check("stripHistory", "Hide old tracker blocks from the AI")}
    ${num("keepRecentBlocks", "Keep blocks in the last N replies", 0, 20)}
    ${check("injectCurrentInfo", "Inject Current Info each turn")}
    ${num("injectDepth", "Inject depth (turns from end)", 0, 50)}
    ${check("includeSyntax", "Include delta syntax cheat sheet")}
    ${num("maxNotes", "Max notebook notes", 3, 60)}`;
}

function moreTab(msg: StateMsg): string {
  const w = msg.state.warnings;
  return `
    ${settingsForm(msg.settings)}
    <h3 class="lgr-h">Audit <span class="lgr-count">${w.length}</span></h3>
    ${w.length ? `<ul class="lgr-notes">${w.slice(-30).reverse().map((x) => `<li class="lgr-note lgr-note--d"><span>${esc(x)}</span></li>`).join("")}</ul>` : `<p class="lgr-empty">Nothing odd so far.</p>`}`;
}

export function renderEmpty(message: string): string {
  return `<div class="lgr"><p class="lgr-empty">${esc(message)}</p></div>`;
}

export function renderState(msg: StateMsg, ui: ViewUi): string {
  const s = msg.state;
  const atLatest = msg.turn === msg.totalTurns;
  const threads = s.notes.length;
  const label: Record<Tab, string> = {
    bonds: `💚 Bonds <span class="lgr-count">${s.bonds.length}</span>`,
    notes: `📓 Notes <span class="lgr-count">${threads}</span>`,
    scene: `🗺️ Scene`,
    more: `⚙︎`,
  };
  const body = ui.tab === "bonds" ? bondsTab(msg, ui) : ui.tab === "notes" ? notesTab(msg) : ui.tab === "scene" ? sceneTab(msg) : moreTab(msg);
  return `
    <div class="lgr">
      <div class="lgr-tabs" role="tablist" aria-label="Ledger sections">
        ${TABS.map((t) => `<button type="button" role="tab" class="lgr-tab" data-act="tab" data-tab="${t}" aria-selected="${t === ui.tab}"${t === "more" ? ` aria-label="Settings and audit"` : ""}>${label[t]}</button>`).join("")}
      </div>
      <nav class="lgr-stepper" aria-label="Ledger turn">
        <button type="button" data-act="prev" ${msg.turn <= 1 ? "disabled" : ""} aria-label="Previous turn">‹</button>
        <span class="lgr-turn">Turn ${msg.turn}<span class="lgr-dim"> / ${msg.totalTurns}</span></span>
        <button type="button" data-act="next" ${atLatest ? "disabled" : ""} aria-label="Next turn">›</button>
        <span class="lgr-spacer"></span>
        ${atLatest ? "" : `<button type="button" data-act="latest">Latest</button>`}
        <button type="button" data-act="copy" title="Copy the Current Info block the AI receives">Copy info</button>
      </nav>
      ${atLatest ? "" : `<p class="lgr-past">Viewing an earlier turn. The AI always gets the latest.</p>`}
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

const V = (name: string, fallback: string) => `var(--lumiverse-${name},${fallback})`;
const BORDER = V("border", "rgba(255,255,255,.12)");
const MUTED = V("text-muted", "rgba(255,255,255,.65)");
const SURFACE = V("surface", "rgba(255,255,255,.04)");

export const STYLES = `
.lgr-w{display:flex;flex-direction:column;height:100%;min-height:0;font-size:14px;color:${V("text", "inherit")}}
.lgr-w__bar{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-bottom:1px solid ${BORDER};cursor:move;flex:none}
.lgr-w__title{flex:1;min-width:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-w__btn{font:inherit;width:28px;height:28px;border-radius:8px;border:1px solid ${BORDER};background:transparent;color:inherit;cursor:pointer;flex:none}
.lgr-w__btn:hover{background:${V("surface-hover", "rgba(255,255,255,.08)")}}
.lgr-w__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.lgr-pill{font:inherit;font-size:13px;font-weight:600;width:100%;height:100%;padding:0 12px;border:0;border-radius:inherit;background:transparent;color:inherit;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
.lgr-w button:focus-visible,.lgr input:focus-visible{outline:2px solid ${V("primary", "currentColor")};outline-offset:1px}

.lgr{line-height:1.5;padding:0 12px 16px}
.lgr-tabs{position:sticky;top:0;z-index:1;display:flex;gap:4px;padding:8px 0 6px;background:${V("bg-elevated", "rgb(29,25,36)")}}
.lgr-tab{font:inherit;font-size:13px;flex:1 1 auto;padding:6px 8px;border-radius:8px;border:1px solid transparent;background:transparent;color:${MUTED};cursor:pointer;white-space:nowrap}
.lgr-tab:hover{background:${SURFACE};color:inherit}
.lgr-tab[aria-selected=true]{background:${V("primary-015", "rgba(140,120,255,.15)")};border-color:${V("primary-050", "rgba(140,120,255,.5)")};color:${V("text", "inherit")};font-weight:600}
.lgr-tab[data-tab=more]{flex:0 0 auto}
.lgr-count{font-weight:400;font-size:12px;color:${MUTED};margin-left:2px}

.lgr-stepper{display:flex;gap:4px;align-items:center;padding:4px 0 8px;border-bottom:1px solid ${BORDER};margin-bottom:10px;font-size:13px}
.lgr-stepper button{font:inherit;font-size:12px;padding:2px 10px;min-height:26px;border-radius:7px;border:1px solid ${BORDER};background:transparent;color:inherit;cursor:pointer}
.lgr-stepper button:hover:not(:disabled){background:${SURFACE}}
.lgr-stepper button:disabled{opacity:.35;cursor:default}
.lgr-turn{font-weight:600;padding:0 6px;font-variant-numeric:tabular-nums}
.lgr-spacer{flex:1}
.lgr-past{margin:-4px 0 10px;font-size:12px;color:${V("warning", "#d19a66")}}
.lgr-dim{color:${MUTED};font-weight:400}
.lgr-empty{color:${MUTED};margin:0;padding:18px 4px;text-align:center}
.lgr-h{font-size:12px;margin:14px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:${MUTED};font-weight:600}
.lgr-panel>.lgr-h:first-child{margin-top:2px}

.lgr-filter{box-sizing:border-box;width:100%;font:inherit;font-size:13px;padding:7px 10px;margin-bottom:10px;border-radius:8px;border:1px solid ${BORDER};background:${V("input-bg", "rgba(0,0,0,.2)")};color:inherit}
.lgr-bonds{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.lgr-bond{--tone:#9aa0a6;padding:8px 12px;border-radius:10px;background:${SURFACE};border:1px solid ${BORDER};border-left:3px solid var(--tone)}
.lgr-bond[hidden]{display:none}
.lgr-tone--hate{--tone:#e5484d}.lgr-tone--cold{--tone:#e08a5b}.lgr-tone--neutral{--tone:#9aa0a6}
.lgr-tone--warm{--tone:#46a758}.lgr-tone--close{--tone:#3fb6a8}.lgr-tone--deep{--tone:#e5679b}
.lgr-bond__head{display:flex;align-items:flex-start;gap:10px}
.lgr-bond__pair{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;font-size:15px}
.lgr-name{font-weight:650}
.lgr-trope{font-size:11px;color:${MUTED};padding:0 5px;border-radius:5px;background:${SURFACE}}
.lgr-arrow{color:${MUTED};font-size:13px}
.lgr-bond__score{text-align:right;line-height:1.15;flex:none}
.lgr-bond__score b{display:block;font-size:20px;color:var(--tone);font-variant-numeric:tabular-nums}
.lgr-bond__score span{font-size:11px;color:${MUTED};text-transform:capitalize}
.lgr-meter{position:relative;height:6px;border-radius:3px;margin:6px 0 6px;background:${V("bg-hover", "rgba(255,255,255,.08)")}}
.lgr-meter__fill{position:absolute;top:0;bottom:0;border-radius:3px;background:var(--tone)}
.lgr-meter__zero{position:absolute;left:${ZERO.toFixed(1)}%;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:${MUTED};border-radius:1px}
.lgr-bond__stats{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;font-size:12px;color:${MUTED};font-variant-numeric:tabular-nums}
.lgr-stat{display:inline-flex;align-items:center;gap:5px}
.lgr-bar{display:inline-block;width:56px;height:5px;border-radius:3px;background:${V("bg-hover", "rgba(255,255,255,.08)")};overflow:hidden}
.lgr-bar>span{display:block;height:100%;background:#f5c84c}
.lgr-pips{display:inline-flex;gap:3px}
.lgr-pips i{width:7px;height:7px;border-radius:50%;border:1px solid ${MUTED}}
.lgr-pips i.on{background:#e5484d;border-color:#e5484d}
.lgr-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:8px}
.lgr-tags--end{margin:0 0 0 auto;justify-content:flex-end}
.lgr-tag{font-size:11px;padding:1px 8px;border-radius:999px;border:1px solid ${BORDER};color:${MUTED}}
.lgr-tag--rom{border-color:#e5679b;color:#e5679b}
.lgr-tag--warn{border-color:#d19a66;color:#d19a66}

.lgr-notes{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.lgr-note{display:flex;gap:8px;padding:8px 10px;border-radius:8px;background:${SURFACE};border-left:3px solid #9aa0a6;overflow-wrap:anywhere}
.lgr-note--t{border-left-color:#5b9cf5}.lgr-note--r{border-left-color:#b48cf2}.lgr-note--d{border-left-color:#d19a66}
.lgr-id{flex:none;font-family:ui-monospace,monospace;font-size:11px;color:${MUTED};padding-top:2px;min-width:2.2em}

.lgr-kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 12px;margin:0}
.lgr-kv dt{color:${MUTED};font-size:13px}
.lgr-kv dd{margin:0;overflow-wrap:anywhere}
.lgr-palette{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.lgr-palette li{display:flex;align-items:center;gap:8px}
.lgr-swatch{width:12px;height:12px;border-radius:3px;flex:none}

.lgr-field{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 0;font-size:13px;border-bottom:1px solid ${BORDER}}
.lgr-field input[type=number]{width:4.5em;font:inherit;color:inherit;background:${V("input-bg", "transparent")};border:1px solid ${BORDER};border-radius:6px;padding:2px 6px}
.lgr-field input[type=checkbox]{width:16px;height:16px;accent-color:${V("primary", "#8c78ff")}}
.lgr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
