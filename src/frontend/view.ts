import { threshold, tierLabel } from "../shared/bonds";
import type { BackendToFrontend } from "../shared/protocol";
import type { Bond, LedgerSettings, NoteKind } from "../shared/types";

type StateMsg = Extract<BackendToFrontend, { type: "ledger:state" }>;

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const KIND_LABEL: Record<NoteKind, string> = { R: "Reminders", T: "Threads", D: "Checks" };

/** Position of BOND on the -10..+20 scale as a 0–100 percentage. */
function bondPct(bond: number): number {
  return Math.round(((bond + 10) / 30) * 100);
}

function bondRow(b: Bond): string {
  const side = (h: string, t: string[]) => `<span class="lgr-handle">${esc(h)}</span>${t.length ? `<span class="lgr-trope">(${esc(t.join(","))})</span>` : ""}`;
  const t = threshold(b);
  const flags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">rom</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : "",
  ].join("");
  return `
    <li class="lgr-bond">
      <div class="lgr-bond__pair">${side(b.a, b.tropesA)} <span aria-hidden="true">↔</span><span class="lgr-sr"> and </span> ${side(b.b, b.tropesB)}</div>
      <div class="lgr-bond__nums">
        <span title="BOND">${b.bond > 0 ? "+" : ""}${b.bond}</span>
        <span title="Sparks">✦ ${b.sparks}/${t}</span>
        <span title="Grudge">⚡ ${b.grudge}</span>
        <span class="lgr-tier">${esc(tierLabel(b.bond))}</span>
      </div>
      <div class="lgr-meter" role="meter" aria-label="BOND" aria-valuemin="-10" aria-valuemax="20" aria-valuenow="${b.bond}">
        <span class="lgr-meter__zero"></span><span class="lgr-meter__fill" style="left:${bondPct(b.bond)}%"></span>
      </div>
      ${flags ? `<div class="lgr-bond__flags">${flags}</div>` : ""}
    </li>`;
}

function settingsForm(s: LedgerSettings): string {
  const check = (key: keyof LedgerSettings, label: string) =>
    `<label class="lgr-field"><input type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}> ${label}</label>`;
  const num = (key: keyof LedgerSettings, label: string, min: number, max: number) =>
    `<label class="lgr-field">${label} <input type="number" data-setting="${key}" min="${min}" max="${max}" value="${s[key]}"></label>`;
  return `
    <details class="lgr-section lgr-settings">
      <summary>Settings</summary>
      ${check("hideInChat", "Hide tracker blocks in chat messages")}
      ${check("stripHistory", "Hide old tracker blocks from the AI")}
      ${num("keepRecentBlocks", "Keep blocks in the last N replies", 0, 20)}
      ${check("injectCurrentInfo", "Inject Current Info each turn")}
      ${num("injectDepth", "Inject depth (history turns from end)", 0, 50)}
      ${check("includeSyntax", "Include delta syntax cheat sheet")}
      ${num("maxNotes", "Max notebook notes", 3, 60)}
    </details>`;
}

export function renderEmpty(message: string): string {
  return `<div class="lgr"><p class="lgr-empty">${esc(message)}</p></div>`;
}

export function renderState(msg: StateMsg): string {
  const s = msg.state;
  const atLatest = msg.turn === msg.totalTurns;
  const notes = (["R", "T", "D"] as NoteKind[])
    .map((k) => {
      const list = s.notes.filter((n) => n.kind === k);
      const items = list.length
        ? list.map((n) => `<li><span class="lgr-id">${esc(n.id)}</span> ${esc(n.text)}</li>`).join("")
        : `<li class="lgr-none">∅</li>`;
      return `<h4>${KIND_LABEL[k]} <span class="lgr-count">${list.length}</span></h4><ul class="lgr-notes">${items}</ul>`;
    })
    .join("");
  const kv = (o: Record<string, string>) =>
    Object.entries(o).map(([k, v]) => `<li><span class="lgr-id">${esc(k)}</span> ${esc(v)}</li>`).join("");

  return `
    <div class="lgr">
      <nav class="lgr-stepper" aria-label="Ledger turn">
        <button type="button" data-act="prev" ${msg.turn <= 1 ? "disabled" : ""} aria-label="Previous turn">◀</button>
        <span class="lgr-turn">#${msg.turn}<span class="lgr-of"> / ${msg.totalTurns}</span></span>
        <button type="button" data-act="next" ${atLatest ? "disabled" : ""} aria-label="Next turn">▶</button>
        <button type="button" data-act="latest" ${atLatest ? "disabled" : ""}>Latest</button>
        <button type="button" data-act="copy" title="Copy the Current Info block the AI receives">Copy</button>
      </nav>
      ${atLatest ? "" : `<p class="lgr-note">Viewing an earlier turn. The AI always receives the latest state.</p>`}
      <section class="lgr-section"><h3>📓 Notebook</h3>${notes}</section>
      ${Object.keys(s.palette).length ? `<section class="lgr-section"><h3>Palette</h3><ul class="lgr-notes">${kv(s.palette)}</ul></section>` : ""}
      ${Object.keys(s.scene).length ? `<section class="lgr-section"><h3>Scene</h3><ul class="lgr-notes">${kv(s.scene)}</ul></section>` : ""}
      ${s.inventory.length ? `<section class="lgr-section"><h3>Inventory</h3><ul class="lgr-notes">${s.inventory.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>` : ""}
      <section class="lgr-section"><h3>💚 Bonds</h3>
        ${s.bonds.length ? `<ul class="lgr-bonds">${s.bonds.map(bondRow).join("")}</ul>` : `<p class="lgr-none">∅</p>`}
      </section>
      ${s.warnings.length ? `<details class="lgr-section lgr-warnings"><summary>Audit (${s.warnings.length})</summary><ul class="lgr-notes">${s.warnings.slice(-30).map((w) => `<li>${esc(w)}</li>`).join("")}</ul></details>` : ""}
      ${settingsForm(msg.settings)}
    </div>`;
}

export const STYLES = `
.lgr-w{display:flex;flex-direction:column;height:100%;min-height:0;font-size:13px;color:inherit}
.lgr-w__bar{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 10px;border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent);cursor:move;flex:none}
.lgr-w__title{flex:1;min-width:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lgr-w__btn{font:inherit;width:28px;height:28px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;color:inherit;cursor:pointer;flex:none}
.lgr-w__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.lgr-pill{font:inherit;font-size:13px;font-weight:600;width:100%;height:100%;padding:0 12px;border:0;border-radius:inherit;background:transparent;color:inherit;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
.lgr-w__btn:focus-visible,.lgr-pill:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.lgr{font-size:13px;line-height:1.45;padding:8px 10px 16px;color:inherit}
.lgr h3{font-size:13px;margin:0 0 6px;font-weight:600}
.lgr h4{font-size:11px;margin:8px 0 2px;text-transform:uppercase;letter-spacing:.04em;opacity:.7;font-weight:600}
.lgr-section{margin-top:12px;padding-top:10px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.lgr-section>summary{cursor:pointer;font-weight:600}
.lgr-stepper{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.lgr-stepper button{font:inherit;padding:3px 9px;border-radius:6px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;color:inherit;cursor:pointer;min-height:28px}
.lgr-stepper button:disabled{opacity:.4;cursor:default}
.lgr-stepper button:focus-visible,.lgr input:focus-visible,.lgr summary:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.lgr-turn{font-weight:700;min-width:4.5em;text-align:center}
.lgr-of{font-weight:400;opacity:.6}
.lgr-note{margin:8px 0 0;font-size:12px;opacity:.75}
.lgr-notes{list-style:none;margin:0;padding:0}
.lgr-notes li{padding:2px 0;overflow-wrap:anywhere}
.lgr-id{display:inline-block;min-width:2.4em;font-family:ui-monospace,monospace;font-size:11px;opacity:.65}
.lgr-count{font-weight:400;opacity:.7}
.lgr-none,.lgr-empty{opacity:.55;margin:0}
.lgr-empty{padding:16px 4px}
.lgr-bonds{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.lgr-bond__pair{font-weight:600;overflow-wrap:anywhere}
.lgr-trope{font-weight:400;opacity:.65;font-size:11px}
.lgr-bond__nums{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;font-variant-numeric:tabular-nums;margin-top:2px}
.lgr-tier{opacity:.7;font-style:italic}
.lgr-meter{position:relative;height:6px;border-radius:3px;margin-top:4px;background:color-mix(in srgb,currentColor 12%,transparent)}
.lgr-meter__zero{position:absolute;left:33.3%;top:-2px;bottom:-2px;width:1px;background:color-mix(in srgb,currentColor 40%,transparent)}
.lgr-meter__fill{position:absolute;top:-2px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:currentColor}
.lgr-bond__flags{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}
.lgr-tag{font-size:11px;padding:0 6px;border-radius:9px;border:1px solid color-mix(in srgb,currentColor 25%,transparent)}
.lgr-tag--rom{border-color:#e06c75;color:#e06c75}
.lgr-tag--warn{border-color:#d19a66;color:#d19a66}
.lgr-field{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:6px 0;font-size:12px}
.lgr-field input[type=number]{width:4.5em;font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:4px;padding:2px 4px}
.lgr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
`;
