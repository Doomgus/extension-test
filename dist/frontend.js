// src/shared/bonds.ts
var TROPES = new Set([
  "tsun",
  "yan",
  "kuu",
  "dan",
  "dere",
  "kuro",
  "gesu",
  "shitto",
  "utsu",
  "kiri",
  "kire",
  "deretsun",
  "usodere",
  "kokudere"
]);
var FAMILIES = new Set(["foe", "pine", "prot", "obst", "fake", "hist", "fate", "crew", "comp"]);
function tierLabel(bond) {
  if (bond <= -9)
    return "vendetta";
  if (bond <= -6)
    return "malice";
  if (bond <= -4)
    return "hostile";
  if (bond <= -2)
    return "cold";
  if (bond <= 1)
    return "neutral";
  if (bond <= 4)
    return "cordial";
  if (bond <= 8)
    return "warm";
  if (bond <= 11)
    return "close";
  if (bond <= 14)
    return "intimate";
  if (bond <= 17)
    return "devoted";
  if (bond <= 19)
    return "proposal-ready";
  return "bonded";
}
function tropeOffset(code, b) {
  switch (code) {
    case "tsun":
      return b.bond < 9 ? 1 : 0;
    case "yan":
      return b.bond <= 7 ? -1 : 0;
    case "dan":
      return b.bond <= 3 ? 2 : 0;
    case "dere":
      return -1;
    case "kuro":
      return -1;
    case "utsu":
      return b.bond < 5 ? 1 : 0;
    case "kokudere":
      return b.rom ? -1 : 0;
    default:
      return 0;
  }
}
var FAMILY_OFFSET = { pine: 2, crew: -1, prot: -1 };
function threshold(b) {
  let t = b.bond <= 3 ? 4 : b.bond <= 11 ? 6 : 8;
  for (const code of [...b.tropesA, ...b.tropesB])
    t += tropeOffset(code, b);
  for (const fam of b.families)
    t += FAMILY_OFFSET[fam] ?? 0;
  if (b.grudge >= 3)
    t += 3;
  return Math.max(2, t);
}

// src/frontend/view.ts
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
var KIND_LABEL = { R: "Reminders", T: "Threads", D: "Checks" };
function bondPct(bond) {
  return Math.round((bond + 10) / 30 * 100);
}
function bondRow(b) {
  const side = (h, t) => `<span class="lgr-handle">${esc(h)}</span>${t.length ? `<span class="lgr-trope">(${esc(t.join(","))})</span>` : ""}`;
  const t = threshold(b);
  const flags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">rom</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : ""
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
function settingsForm(s) {
  const check = (key, label) => `<label class="lgr-field"><input type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}> ${label}</label>`;
  const num = (key, label, min, max) => `<label class="lgr-field">${label} <input type="number" data-setting="${key}" min="${min}" max="${max}" value="${s[key]}"></label>`;
  return `
    <details class="lgr-section lgr-settings">
      <summary>Settings</summary>
      ${check("stripHistory", "Hide old tracker blocks from the AI")}
      ${num("keepRecentBlocks", "Keep blocks in the last N replies", 0, 20)}
      ${check("injectCurrentInfo", "Inject Current Info each turn")}
      ${num("injectDepth", "Inject depth (history turns from end)", 0, 50)}
      ${check("includeSyntax", "Include delta syntax cheat sheet")}
      ${num("maxNotes", "Max notebook notes", 3, 60)}
    </details>`;
}
function renderEmpty(message) {
  return `<div class="lgr"><p class="lgr-empty">${esc(message)}</p></div>`;
}
function renderState(msg) {
  const s = msg.state;
  const atLatest = msg.turn === msg.totalTurns;
  const notes = ["R", "T", "D"].map((k) => {
    const list = s.notes.filter((n) => n.kind === k);
    const items = list.length ? list.map((n) => `<li><span class="lgr-id">${esc(n.id)}</span> ${esc(n.text)}</li>`).join("") : `<li class="lgr-none">∅</li>`;
    return `<h4>${KIND_LABEL[k]} <span class="lgr-count">${list.length}</span></h4><ul class="lgr-notes">${items}</ul>`;
  }).join("");
  const kv = (o) => Object.entries(o).map(([k, v]) => `<li><span class="lgr-id">${esc(k)}</span> ${esc(v)}</li>`).join("");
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
      <section class="lgr-section"><h3>\uD83D\uDCD3 Notebook</h3>${notes}</section>
      ${Object.keys(s.palette).length ? `<section class="lgr-section"><h3>Palette</h3><ul class="lgr-notes">${kv(s.palette)}</ul></section>` : ""}
      ${Object.keys(s.scene).length ? `<section class="lgr-section"><h3>Scene</h3><ul class="lgr-notes">${kv(s.scene)}</ul></section>` : ""}
      ${s.inventory.length ? `<section class="lgr-section"><h3>Inventory</h3><ul class="lgr-notes">${s.inventory.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>` : ""}
      <section class="lgr-section"><h3>\uD83D\uDC9A Bonds</h3>
        ${s.bonds.length ? `<ul class="lgr-bonds">${s.bonds.map(bondRow).join("")}</ul>` : `<p class="lgr-none">∅</p>`}
      </section>
      ${s.warnings.length ? `<details class="lgr-section lgr-warnings"><summary>Audit (${s.warnings.length})</summary><ul class="lgr-notes">${s.warnings.slice(-30).map((w) => `<li>${esc(w)}</li>`).join("")}</ul></details>` : ""}
      ${settingsForm(msg.settings)}
    </div>`;
}
var STYLES = `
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

// src/frontend.ts
var TAB_ID = "ledger";
var ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M12 9.5c-.8-1.2-3-1-3 .8 0 1.4 3 3.2 3 3.2s3-1.8 3-3.2c0-1.8-2.2-2-3-.8z"/></svg>`;
function setup(ctx) {
  const tab = ctx.ui.registerDrawerTab({
    id: TAB_ID,
    title: "Ledger · Notebook & Bonds",
    shortName: "Ledger",
    headerTitle: "Ledger",
    description: "Current GM's Notebook and Bonds state for this chat",
    keywords: ["notebook", "bonds", "tracker", "ledger"],
    iconSvg: ICON
  });
  const root = tab.root;
  const style = document.createElement("style");
  style.textContent = STYLES;
  const body = document.createElement("div");
  root.replaceChildren(style, body);
  let chatId = null;
  let viewTurn;
  let last = null;
  let disposed = false;
  const send = (msg) => ctx.sendToBackend(msg);
  function request() {
    chatId = ctx.getActiveChat().chatId;
    if (!chatId) {
      last = null;
      body.innerHTML = renderEmpty("Open a chat to see its ledger.");
      tab.setBadge(null);
      return;
    }
    send({ type: "ledger:get", chatId, turn: viewTurn });
  }
  function show(msg) {
    if (msg.chatId !== chatId)
      return;
    last = msg;
    if (msg.totalTurns === 0) {
      body.innerHTML = renderEmpty("No tracker blocks in this chat yet. They appear after the first reply that writes a \uD83D\uDCD3 Δ footer.");
    } else {
      body.innerHTML = renderState(msg);
    }
    tab.setBadge(msg.totalTurns ? `#${msg.totalTurns}` : null);
  }
  const offBackend = ctx.onBackendMessage((raw) => {
    if (disposed)
      return;
    const msg = raw;
    if (msg.type === "ledger:state")
      show(msg);
    else if (msg.type === "ledger:changed" && msg.chatId === chatId)
      request();
    else if (msg.type === "ledger:settings")
      request();
    else if (msg.type === "ledger:error")
      body.innerHTML = renderEmpty(`Ledger error: ${msg.message}`);
  });
  const onClick = (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn || !last)
      return;
    const act = btn.dataset.act;
    if (act === "prev")
      viewTurn = Math.max(1, last.turn - 1);
    else if (act === "next")
      viewTurn = last.turn + 1 >= last.totalTurns ? undefined : last.turn + 1;
    else if (act === "latest")
      viewTurn = undefined;
    else if (act === "copy") {
      navigator.clipboard?.writeText(last.currentInfo).catch(() => {});
      return;
    }
    request();
  };
  const onChange = (e) => {
    const input = e.target;
    const key = input.dataset.setting;
    if (!key)
      return;
    const value = input.type === "checkbox" ? input.checked : Number(input.value);
    send({ type: "ledger:settings", patch: { [key]: value } });
  };
  body.addEventListener("click", onClick);
  body.addEventListener("change", onChange);
  const offs = [offBackend, tab.onActivate(request)];
  for (const event of ["CHAT_SWITCHED", "GENERATION_ENDED", "MESSAGE_SWIPED", "MESSAGE_DELETED", "MESSAGE_EDITED"]) {
    try {
      offs.push(ctx.events.on(event, () => {
        if (event === "CHAT_SWITCHED")
          viewTurn = undefined;
        request();
      }));
    } catch {}
  }
  request();
  return () => {
    disposed = true;
    for (const off of offs)
      off();
    body.removeEventListener("click", onClick);
    body.removeEventListener("change", onChange);
    tab.destroy();
  };
}
export {
  setup
};
