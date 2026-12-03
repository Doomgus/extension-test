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

/** Tone bucket for a BOND value; drives colour only. Rose is kept for rom pairs. */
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

const pos = (v: number) => ((v + 10) / 30) * 100;
const ZERO = pos(0);
/** First value of each tier on the -10..+20 scale. */
const TIER_STARTS = [-8, -5, -3, -1, 2, 5, 9, 12, 15, 18, 20];

function meter(b: Bond): string {
  const p = pos(b.bond);
  const left = Math.min(p, ZERO);
  const ticks = TIER_STARTS.map((v) => `<i style="left:${pos(v - 0.5).toFixed(1)}%"></i>`).join("");
  return `<div class="lgr-meter" role="meter" aria-label="BOND ${b.bond} on a scale of -10 to +20" aria-valuemin="-10" aria-valuemax="20" aria-valuenow="${b.bond}">
      <span class="lgr-meter__ticks" aria-hidden="true">${ticks}</span>
      <span class="lgr-meter__fill" style="left:${left.toFixed(1)}%;width:${Math.abs(p - ZERO).toFixed(1)}%"></span>
      <span class="lgr-meter__zero"></span>
      <span class="lgr-meter__mark" style="left:${p.toFixed(1)}%"></span>
    </div>`;
}

function bondCard(b: Bond, colors: Map<string, string>): string {
  const name = (h: string, tropes: string[]) => {
    const c = colors.get(h);
    return `<span class="lgr-name"${c ? ` style="--nm:${c}"` : ""}>${esc(h)}</span>${tropes.length ? `<span class="lgr-trope">${esc(tropes.join(" · "))}</span>` : ""}`;
  };
  const t = threshold(b);
  const stars = Array.from({ length: Math.max(t, b.sparks) }, (_, i) => `<i class="${i < b.sparks ? "on" : ""}">✦</i>`).join("");
  const marks = Array.from({ length: 5 }, (_, i) => `<i class="${i < b.grudge ? "on" : ""}"></i>`).join("");
  const tier = tierLabel(b.bond, b.rom);
  const tags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">♥ romance</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : "",
  ].join("");
  const search = `${b.a} ${b.b} ${b.tropesA.join(" ")} ${b.tropesB.join(" ")} ${b.families.join(" ")} ${tier}`.toLowerCase();
  return `
    <li class="lgr-bond lgr-tone--${tone(b.bond, b.rom)}" data-search="${esc(search)}">
      <div class="lgr-bond__seal" aria-label="BOND ${b.bond}"><b>${b.bond > 0 ? "+" : ""}${b.bond}</b></div>
      <div class="lgr-bond__main">
        <div class="lgr-bond__pair">${name(b.a, b.tropesA)}<span class="lgr-arrow" aria-hidden="true">⟷</span><span class="lgr-sr"> and </span>${name(b.b, b.tropesB)}</div>
        <div class="lgr-bond__tier">${esc(tier.charAt(0).toUpperCase() + tier.slice(1))}${tags ? ` <span class="lgr-tags">${tags}</span>` : ""}</div>
        ${meter(b)}
        <div class="lgr-bond__stats">
          <span class="lgr-stars" title="Sparks: ${b.sparks} of ${t} for the next BOND point">${stars}</span>
          <span class="lgr-grudge" title="Grudge: ${b.grudge} of 5 (5 = BOND −1)"><span class="lgr-grudge__label">grudge</span>${marks}</span>
        </div>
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
  return parts.length ? `<div class="lgr-scene">${parts.join("")}</div>` : `<p class="lgr-empty">No scene, inventory or palette recorded yet.</p>`;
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
    bonds: `Bonds <span class="lgr-count">${s.bonds.length}</span>`,
    notes: `Notebook <span class="lgr-count">${threads}</span>`,
    scene: `Scene`,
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
        <span class="lgr-turn"><span class="lgr-dim">Folio</span> ${msg.turn}<span class="lgr-dim"> of ${msg.totalTurns}</span></span>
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

const SERIF = `"Iowan Old Style","Palatino Linotype","Book Antiqua",Palatino,Georgia,serif`;

/*
 * Look: a GM's ledger bound in dark leather. Ink-dark paper with faint gold
 * rules, serif type, index-tab navigation, wax-seal scores and an engraved
 * BOND scale. Self-contained colours, so it reads the same on any theme.
 */
export const STYLES = `
.lgr-w{
  --paper:#17130f;--paper-2:#201a14;--ink:#ece3d0;--ink-2:#b5a98f;--ink-3:#8a7f6a;
  --gold:#d6a84e;--gold-2:#a4802f;--rule:rgba(214,168,78,.16);--rule-2:rgba(214,168,78,.32);
  --t-hate:#d0493f;--t-cold:#cf7b47;--t-neutral:#a39a88;--t-cordial:#c9b77a;--t-warm:#93b866;--t-close:#5fb7a2;--t-deep:#e2b04a;--t-rom:#e07393;
  display:flex;flex-direction:column;height:100%;min-height:0;font-family:${SERIF};font-size:14px;color:var(--ink);
  background:linear-gradient(180deg,var(--paper-2),var(--paper) 140px);
  box-shadow:inset 0 0 0 1px var(--rule-2),inset 0 0 40px rgba(0,0,0,.45);border-radius:inherit}
.lgr-w__bar{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 14px;cursor:move;flex:none;border-bottom:1px solid var(--rule-2);
  background:linear-gradient(180deg,rgba(214,168,78,.10),transparent)}
.lgr-w__title{flex:1;min-width:0;font-size:13px;letter-spacing:.04em;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-w__btn{font:inherit;width:26px;height:26px;border-radius:50%;border:1px solid var(--rule-2);background:transparent;color:var(--gold);cursor:pointer;flex:none}
.lgr-w__btn:hover{background:rgba(214,168,78,.12)}
.lgr-w__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--gold-2) transparent}
.lgr-pill{font-family:${SERIF};font-size:13px;letter-spacing:.03em;width:100%;height:100%;padding:0 14px;border:0;border-radius:inherit;cursor:pointer;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;color:var(--gold);
  background:linear-gradient(180deg,#241d16,#17130f);box-shadow:inset 0 0 0 1px rgba(214,168,78,.4)}
.lgr-w button:focus-visible,.lgr-pill:focus-visible,.lgr input:focus-visible{outline:2px solid var(--gold);outline-offset:1px}

.lgr{line-height:1.5;padding:0 14px 18px}
.lgr-tabs{position:sticky;top:0;z-index:2;display:flex;gap:2px;padding:10px 0 0;margin:0 -14px;padding-left:12px;padding-right:12px;
  background:var(--paper-2);border-bottom:1px solid var(--rule-2)}
.lgr-tab{font-family:${SERIF};font-size:12px;font-variant:small-caps;letter-spacing:.08em;text-transform:lowercase;flex:1 1 auto;
  padding:5px 8px 6px;margin-bottom:-1px;border:1px solid transparent;border-bottom:0;border-radius:7px 7px 0 0;background:transparent;color:var(--ink-3);cursor:pointer;white-space:nowrap}
.lgr-tab:hover{color:var(--ink-2)}
.lgr-tab[aria-selected=true]{color:var(--gold);background:var(--paper);border-color:var(--rule-2);box-shadow:inset 0 2px 0 var(--gold)}
.lgr-tab[data-tab=more]{flex:0 0 auto;font-variant:normal}
.lgr-count{font-variant-numeric:lining-nums;font-size:11px;color:var(--ink-3);margin-left:3px}

.lgr-stepper{display:flex;gap:4px;align-items:center;padding:9px 0;border-bottom:1px dashed var(--rule-2);margin-bottom:10px;font-size:13px}
.lgr-stepper button{font-family:${SERIF};font-size:12px;padding:1px 10px;min-height:24px;border-radius:12px;border:1px solid var(--rule-2);background:transparent;color:var(--ink-2);cursor:pointer}
.lgr-stepper button:hover:not(:disabled){color:var(--gold);border-color:var(--gold-2)}
.lgr-stepper button:disabled{opacity:.3;cursor:default}
.lgr-turn{padding:0 6px;font-variant-numeric:lining-nums tabular-nums;color:var(--ink)}
.lgr-spacer{flex:1}
.lgr-past{margin:-4px 0 10px;font-size:12px;font-style:italic;color:var(--t-cold)}
.lgr-dim{color:var(--ink-3)}
.lgr-empty{color:var(--ink-3);font-style:italic;margin:0;padding:20px 4px;text-align:center}
.lgr-h{display:flex;align-items:center;gap:8px;font-size:12px;font-variant:small-caps;text-transform:lowercase;letter-spacing:.12em;color:var(--gold);font-weight:400;margin:16px 0 6px}
.lgr-h::after{content:"";flex:1;height:1px;background:var(--rule-2)}
.lgr-panel>.lgr-h:first-child{margin-top:2px}

.lgr-filter{box-sizing:border-box;width:100%;font-family:${SERIF};font-size:13px;font-style:italic;padding:5px 2px;margin-bottom:6px;border:0;border-bottom:1px solid var(--rule-2);
  border-radius:0;background:transparent;color:var(--ink)}
.lgr-filter::placeholder{color:var(--ink-3)}
.lgr-bonds{list-style:none;margin:0;padding:0}
.lgr-bond{--tone:var(--t-neutral);display:flex;gap:12px;padding:11px 0 10px;border-bottom:1px solid var(--rule)}
.lgr-bond[hidden]{display:none}
.lgr-tone--hate{--tone:var(--t-hate)}.lgr-tone--cold{--tone:var(--t-cold)}.lgr-tone--neutral{--tone:var(--t-neutral)}
.lgr-tone--cordial{--tone:var(--t-cordial)}.lgr-tone--warm{--tone:var(--t-warm)}.lgr-tone--close{--tone:var(--t-close)}
.lgr-tone--deep{--tone:var(--t-deep)}.lgr-tone--rom{--tone:var(--t-rom)}
.lgr-bond__seal{flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;margin-top:2px;
  background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--tone) 38%,transparent),color-mix(in srgb,var(--tone) 12%,transparent) 70%);
  box-shadow:0 0 0 1px color-mix(in srgb,var(--tone) 70%,transparent),0 0 0 3px var(--paper),0 0 0 4px color-mix(in srgb,var(--tone) 30%,transparent)}
.lgr-bond__seal b{font-size:16px;font-weight:700;color:var(--tone);font-variant-numeric:lining-nums tabular-nums;letter-spacing:-.02em}
.lgr-bond__main{flex:1;min-width:0}
.lgr-bond__pair{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 6px;font-size:16px;line-height:1.3}
.lgr-name{color:var(--ink);font-weight:600}
.lgr-name[style]{color:color-mix(in srgb,var(--nm) 78%,#fff)}
.lgr-trope{font-size:11px;font-style:italic;color:var(--ink-3)}
.lgr-arrow{color:var(--gold-2);font-size:13px}
.lgr-bond__tier{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:1px;font-size:12px;font-style:italic;color:var(--tone)}
.lgr-meter{position:relative;height:12px;margin:5px 0 3px}
.lgr-meter::before{content:"";position:absolute;left:0;right:0;top:5px;height:2px;background:var(--rule-2);border-radius:1px}
.lgr-meter__ticks i{position:absolute;top:3px;width:1px;height:6px;background:var(--rule-2)}
.lgr-meter__fill{position:absolute;top:5px;height:2px;background:var(--tone);border-radius:1px}
.lgr-meter__zero{position:absolute;left:${ZERO.toFixed(1)}%;top:1px;width:1px;height:10px;background:var(--ink-3)}
.lgr-meter__mark{position:absolute;top:2px;width:8px;height:8px;margin-left:-4px;transform:rotate(45deg);background:var(--tone);box-shadow:0 0 0 2px var(--paper)}
.lgr-bond__stats{display:flex;align-items:center;justify-content:space-between;gap:6px 12px;flex-wrap:wrap}
.lgr-stars{display:inline-flex;gap:2px;font-size:11px;line-height:1}
.lgr-stars i{font-style:normal;color:color-mix(in srgb,var(--ink-3) 55%,transparent)}
.lgr-stars i.on{color:var(--gold);text-shadow:0 0 6px rgba(214,168,78,.55)}
.lgr-grudge{display:inline-flex;align-items:center;gap:3px}
.lgr-grudge__label{font-size:10px;font-variant:small-caps;letter-spacing:.08em;color:var(--ink-3);margin-right:3px}
.lgr-grudge i{width:3px;height:10px;border-radius:1px;background:color-mix(in srgb,var(--ink-3) 35%,transparent);transform:skewX(-18deg)}
.lgr-grudge i.on{background:var(--t-hate)}
.lgr-tags{display:inline-flex;gap:4px;flex-wrap:wrap;font-style:normal;text-transform:none}
.lgr-tag{font-size:10px;font-variant:small-caps;letter-spacing:.06em;padding:0 6px;border-radius:3px;border:1px solid var(--rule-2);color:var(--ink-2)}
.lgr-tag--rom{border-color:var(--t-rom);color:var(--t-rom)}
.lgr-tag--warn{border-color:var(--t-cold);color:var(--t-cold)}
.lgr-scene .lgr-tag{font-size:12px;font-variant:normal;letter-spacing:0;padding:1px 8px}

.lgr-notes{list-style:none;margin:0;padding:0}
.lgr-note{display:grid;grid-template-columns:2.6em 1fr;gap:0 10px;padding:7px 0;border-bottom:1px solid var(--rule);overflow-wrap:anywhere}
.lgr-id{font-size:11px;font-variant-numeric:lining-nums;color:var(--nk,var(--ink-3));padding-top:2px;text-align:right;border-right:1px solid color-mix(in srgb,var(--nk,var(--ink-3)) 55%,transparent);padding-right:8px}
.lgr-note--t{--nk:#79a8e0}.lgr-note--r{--nk:#b796de}.lgr-note--d{--nk:var(--t-cold)}
.lgr-note--d:not(:has(.lgr-id)){grid-template-columns:1fr}

.lgr-kv{display:grid;grid-template-columns:max-content 1fr;gap:5px 14px;margin:0}
.lgr-kv dt{color:var(--ink-3);font-style:italic}
.lgr-kv dd{margin:0;overflow-wrap:anywhere}
.lgr-palette{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:5px 12px}
.lgr-palette li{display:flex;align-items:center;gap:7px;min-width:0;font-size:13px}
.lgr-palette b{font-weight:600}
.lgr-palette .lgr-dim{font-size:11px;font-style:italic;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-swatch{width:10px;height:10px;border-radius:50%;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.5),0 0 0 2px var(--rule-2)}

.lgr-field{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:7px 0;font-size:13px;border-bottom:1px solid var(--rule)}
.lgr-field input[type=number]{width:4.5em;font-family:${SERIF};font-size:13px;color:var(--ink);background:transparent;border:0;border-bottom:1px solid var(--rule-2);padding:1px 4px;text-align:right}
.lgr-field input[type=checkbox]{width:15px;height:15px;accent-color:var(--gold)}
.lgr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
