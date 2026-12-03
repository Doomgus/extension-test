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
function tierLabel(bond, rom = false) {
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
    return rom ? "intimate" : "ride-or-die";
  if (bond <= 17)
    return rom ? "devoted" : "chosen family";
  if (bond <= 19)
    return rom ? "proposal-ready" : "vow offered";
  return rom ? "bonded for life" : "unbreakable vow";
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
var TABS = ["bonds", "notes", "scene", "more"];
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
var KIND = {
  T: { label: "Threads", cls: "t" },
  R: { label: "Reminders", cls: "r" },
  D: { label: "Checks", cls: "d" }
};
function tone(bond) {
  if (bond <= -6)
    return "hate";
  if (bond <= -2)
    return "cold";
  if (bond <= 1)
    return "neutral";
  if (bond <= 8)
    return "warm";
  if (bond <= 11)
    return "close";
  return "deep";
}
var HEX = /#[0-9a-f]{3,8}\b/i;
function paletteColors(palette) {
  const out = new Map;
  for (const [h, v] of Object.entries(palette)) {
    const m = HEX.exec(v);
    if (m)
      out.set(h, m[0]);
  }
  return out;
}
var ZERO = 10 / 30 * 100;
function meter(b) {
  const pct = (b.bond + 10) / 30 * 100;
  const left = Math.min(pct, ZERO);
  const width = Math.abs(pct - ZERO);
  return `<div class="lgr-meter" role="meter" aria-label="BOND ${b.bond} of -10 to +20" aria-valuemin="-10" aria-valuemax="20" aria-valuenow="${b.bond}">
      <span class="lgr-meter__fill" style="left:${left.toFixed(1)}%;width:${Math.max(width, 1.2).toFixed(1)}%"></span>
      <span class="lgr-meter__zero"></span>
    </div>`;
}
function bondCard(b, colors) {
  const name = (h, tropes) => {
    const c = colors.get(h);
    return `<span class="lgr-name"${c ? ` style="color:${c}"` : ""}>${esc(h)}</span>${tropes.length ? `<span class="lgr-trope">${esc(tropes.join(" · "))}</span>` : ""}`;
  };
  const t = threshold(b);
  const sparkPct = Math.min(100, Math.round(b.sparks / t * 100));
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < b.grudge ? "on" : ""}"></i>`).join("");
  const tags = [
    b.rom ? `<span class="lgr-tag lgr-tag--rom">♥ romance</span>` : "",
    ...b.families.map((f) => `<span class="lgr-tag">${esc(f)}</span>`),
    b.needsRepair ? `<span class="lgr-tag lgr-tag--warn">needs repair</span>` : "",
    b.obsessive ? `<span class="lgr-tag lgr-tag--warn">obsessive</span>` : ""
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
function bondsTab(msg, ui) {
  const bonds = [...msg.state.bonds].sort((x, y) => y.bond - x.bond || y.sparks - x.sparks);
  if (!bonds.length)
    return `<p class="lgr-empty">No bonds yet. They appear once a reply writes a \uD83D\uDC9A block or a B line.</p>`;
  const colors = paletteColors(msg.state.palette);
  return `
    <input class="lgr-filter" type="search" data-filter placeholder="Filter by name, trope or tier…" aria-label="Filter bonds" value="${esc(ui.filter)}">
    <ul class="lgr-bonds">${bonds.map((b) => bondCard(b, colors)).join("")}</ul>
    <p class="lgr-empty lgr-nomatch" hidden>No bonds match.</p>`;
}
function notesTab(msg) {
  const s = msg.state;
  if (!s.notes.length)
    return `<p class="lgr-empty">The notebook is empty.</p>`;
  return ["T", "R", "D"].map((k) => {
    const list = s.notes.filter((n) => n.kind === k);
    if (!list.length)
      return "";
    return `<h3 class="lgr-h">${KIND[k].label} <span class="lgr-count">${list.length}</span></h3>
        <ul class="lgr-notes">${list.map((n) => `<li class="lgr-note lgr-note--${KIND[k].cls}"><span class="lgr-id">${esc(n.id)}</span><span>${esc(n.text)}</span></li>`).join("")}</ul>`;
  }).join("");
}
function sceneTab(msg) {
  const s = msg.state;
  const scene = Object.entries(s.scene);
  const palette = Object.entries(s.palette);
  const parts = [];
  if (scene.length)
    parts.push(`<h3 class="lgr-h">Scene</h3><dl class="lgr-kv">${scene.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`);
  if (s.inventory.length)
    parts.push(`<h3 class="lgr-h">Inventory <span class="lgr-count">${s.inventory.length}</span></h3><div class="lgr-tags">${s.inventory.map((i) => `<span class="lgr-tag">${esc(i)}</span>`).join("")}</div>`);
  if (palette.length)
    parts.push(`<h3 class="lgr-h">Cast palette</h3><ul class="lgr-palette">${palette.map(([h, v]) => {
      const hex = HEX.exec(v)?.[0];
      const rest = hex ? v.replace(hex, "").trim() : v;
      return `<li>${hex ? `<span class="lgr-swatch" style="background:${hex}"></span>` : ""}<b${hex ? ` style="color:${hex}"` : ""}>${esc(h)}</b> <span class="lgr-dim">${esc(rest)}</span></li>`;
    }).join("")}</ul>`);
  return parts.join("") || `<p class="lgr-empty">No scene, inventory or palette recorded yet.</p>`;
}
function settingsForm(s) {
  const check = (key, label) => `<label class="lgr-field"><span>${label}</span><input type="checkbox" data-setting="${key}" ${s[key] ? "checked" : ""}></label>`;
  const num = (key, label, min, max) => `<label class="lgr-field"><span>${label}</span><input type="number" data-setting="${key}" min="${min}" max="${max}" value="${s[key]}"></label>`;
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
function moreTab(msg) {
  const w = msg.state.warnings;
  return `
    ${settingsForm(msg.settings)}
    <h3 class="lgr-h">Audit <span class="lgr-count">${w.length}</span></h3>
    ${w.length ? `<ul class="lgr-notes">${w.slice(-30).reverse().map((x) => `<li class="lgr-note lgr-note--d"><span>${esc(x)}</span></li>`).join("")}</ul>` : `<p class="lgr-empty">Nothing odd so far.</p>`}`;
}
function renderEmpty(message) {
  return `<div class="lgr"><p class="lgr-empty">${esc(message)}</p></div>`;
}
function renderState(msg, ui) {
  const s = msg.state;
  const atLatest = msg.turn === msg.totalTurns;
  const threads = s.notes.length;
  const label = {
    bonds: `\uD83D\uDC9A Bonds <span class="lgr-count">${s.bonds.length}</span>`,
    notes: `\uD83D\uDCD3 Notes <span class="lgr-count">${threads}</span>`,
    scene: `\uD83D\uDDFA️ Scene`,
    more: `⚙︎`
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
function applyFilter(root, filter) {
  const q = filter.trim().toLowerCase();
  let shown = 0;
  root.querySelectorAll(".lgr-bond").forEach((li) => {
    const hit = !q || (li.dataset.search ?? "").includes(q);
    li.hidden = !hit;
    if (hit)
      shown++;
  });
  const none = root.querySelector(".lgr-nomatch");
  if (none)
    none.hidden = shown > 0;
}
var V = (name, fallback) => `var(--lumiverse-${name},${fallback})`;
var BORDER = V("border", "rgba(255,255,255,.12)");
var MUTED = V("text-muted", "rgba(255,255,255,.65)");
var SURFACE = V("surface", "rgba(255,255,255,.04)");
var STYLES = `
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

// src/shared/parse.ts
function classifySummary(summary) {
  const s = summary.replace(/<[^>]+>/g, "").trim();
  if (/Δ|\bdelta\b/i.test(s) && /📓|💚|ledger/i.test(s))
    return "delta";
  if (/GM[’'`]?S?\s*NOTEBOOK/i.test(s))
    return "notebook";
  if (s.includes("\uD83D\uDC9A"))
    return "bonds";
  return null;
}
var ARROW = "(?:↔|<->|<>|⟷)";
var HANDLE = "([^\\s()\\[\\]↔<>,]+)";
var PAIR_RE = new RegExp(`^${HANDLE}(?:\\(([^)]*)\\))?\\s*${ARROW}\\s*${HANDLE}(?:\\(([^)]*)\\))?\\s*(.*)$`);

// src/frontend/hide.ts
var ATTR = "data-lgr-hidden";
var OBSERVE = { childList: true, subtree: true, characterData: true };
function startHider(ctx, initiallyEnabled) {
  let enabled = initiallyEnabled;
  let offTag = null;
  const hiddenEls = new Set;
  const observedRoots = new WeakSet;
  function registerTag() {
    offTag?.();
    offTag = enabled ? ctx.messages.registerTagInterceptor({ tagName: "ledger", removeFromMessage: true }, () => {}) : null;
  }
  function isTracker(el) {
    const summary = el.querySelector(":scope > summary");
    return !!summary && classifySummary(summary.innerHTML) !== null;
  }
  function inMessage(el) {
    let node = el;
    while (node) {
      try {
        if (ctx.dom.getMessageId(node) !== null)
          return true;
      } catch {
        return false;
      }
      const root = node.getRootNode();
      node = root instanceof ShadowRoot ? root.host : null;
    }
    return false;
  }
  function hide(el) {
    el.setAttribute(ATTR, "");
    el.style.setProperty("display", "none", "important");
    hiddenEls.add(el);
  }
  function unhide(el) {
    el.removeAttribute(ATTR);
    el.style.removeProperty("display");
    hiddenEls.delete(el);
  }
  function apply(el) {
    if (!(el instanceof HTMLElement) || !isTracker(el) || !inMessage(el))
      return;
    if (enabled)
      hide(el);
    else if (el.hasAttribute(ATTR))
      unhide(el);
  }
  function scan(root) {
    if (root instanceof Element && root.matches("details"))
      apply(root);
    root.querySelectorAll("details").forEach(apply);
    const hosts = root.querySelectorAll("*");
    const self = root instanceof Element && root.shadowRoot ? [root] : [];
    for (const host of [...self, ...hosts]) {
      const shadow = host.shadowRoot;
      if (!shadow || !inMessage(host))
        continue;
      if (!observedRoots.has(shadow)) {
        observedRoots.add(shadow);
        observer.observe(shadow, OBSERVE);
      }
      scan(shadow);
    }
  }
  const pending = new Set;
  let timer = null;
  function flush() {
    timer = null;
    for (const node of pending)
      if (node.isConnected)
        scan(node);
    pending.clear();
  }
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes)
        if (n.nodeType === 1)
          pending.add(n);
      const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const host = target?.closest("details");
      if (host)
        pending.add(host);
    }
    if (pending.size && !timer)
      timer = setTimeout(flush, 30);
  });
  observer.observe(document.body, OBSERVE);
  registerTag();
  scan(document);
  return {
    setEnabled(next) {
      if (next === enabled)
        return;
      enabled = next;
      registerTag();
      if (!enabled)
        for (const el of [...hiddenEls])
          unhide(el);
      scan(document);
    },
    rescan() {
      scan(document);
    },
    stop() {
      observer.disconnect();
      if (timer)
        clearTimeout(timer);
      offTag?.();
      for (const el of [...hiddenEls])
        unhide(el);
    }
  };
}

// src/frontend.ts
var UI_KEY = "ledger.ui.v1";
var EXPANDED = { width: 380, height: 560 };
var COLLAPSED = { width: 210, height: 40 };
function loadPrefs() {
  try {
    const raw = localStorage.getItem(UI_KEY);
    if (raw)
      return { collapsed: false, ...JSON.parse(raw) };
  } catch {}
  return { collapsed: false };
}
function savePrefs(p) {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify(p));
  } catch {}
}
function viewport() {
  return { w: window.innerWidth || 1024, h: window.innerHeight || 768 };
}
function expandedSize() {
  const { w, h } = viewport();
  return { width: Math.min(EXPANDED.width, w - 16), height: Math.min(EXPANDED.height, h - 96) };
}
function clampPos(x, y, width, height) {
  const { w, h } = viewport();
  return {
    x: Math.max(8, Math.min(x, w - width - 8)),
    y: Math.max(8, Math.min(y, h - height - 8))
  };
}
function pillText(msg) {
  if (!msg || msg.totalTurns === 0)
    return "\uD83D\uDCD3 Ledger";
  const threads = msg.state.notes.filter((n) => n.kind === "T").length;
  return `\uD83D\uDCD3 #${msg.totalTurns} · \uD83E\uDDF5 ${threads} · \uD83D\uDC9A ${msg.state.bonds.length}`;
}
function setup(ctx) {
  const prefs = loadPrefs();
  const size = prefs.collapsed ? COLLAPSED : expandedSize();
  const { w } = viewport();
  const start = clampPos(prefs.x ?? w - size.width - 16, prefs.y ?? 80, size.width, size.height);
  const widget = ctx.ui.createFloatWidget({
    width: size.width,
    height: size.height,
    initialPosition: start,
    snapToEdge: false,
    tooltip: "Ledger · Notebook & Bonds"
  });
  const root = widget.root;
  root.style.height = "100%";
  const style = document.createElement("style");
  style.textContent = STYLES;
  const shell = document.createElement("div");
  shell.className = "lgr-w";
  root.replaceChildren(style, shell);
  let chatId = null;
  let viewTurn;
  let last = null;
  let emptyHtml = renderEmpty("Loading…");
  let filter = "";
  let disposed = false;
  const tab = () => prefs.tab && TABS.includes(prefs.tab) ? prefs.tab : "bonds";
  const send = (msg) => ctx.sendToBackend(msg);
  const hider = startHider(ctx, true);
  function paint() {
    if (prefs.collapsed) {
      shell.innerHTML = `<button type="button" class="lgr-pill" data-act="expand" aria-label="Expand Ledger" aria-expanded="false">${esc(pillText(last))}</button>`;
      return;
    }
    const prev = shell.querySelector("input[data-filter]");
    const refocus = !!prev && prev === root.getRootNode().activeElement;
    const scroll = shell.querySelector(".lgr-w__body")?.scrollTop ?? 0;
    const bodyHtml = emptyHtml ?? (last ? renderState(last, { tab: tab(), filter }) : "");
    shell.innerHTML = `
      <div class="lgr-w__bar">
        <span class="lgr-w__title">${esc(pillText(last))}</span>
        <button type="button" class="lgr-w__btn" data-act="collapse" aria-label="Collapse Ledger" aria-expanded="true">–</button>
      </div>
      <div class="lgr-w__body">${bodyHtml}</div>`;
    const body = shell.querySelector(".lgr-w__body");
    if (body)
      body.scrollTop = scroll;
    applyFilter(shell, filter);
    if (refocus) {
      const input = shell.querySelector("input[data-filter]");
      input?.focus();
      input?.setSelectionRange(filter.length, filter.length);
    }
  }
  function setCollapsed(collapsed) {
    prefs.collapsed = collapsed;
    const next = collapsed ? COLLAPSED : expandedSize();
    widget.setSize(next.width, next.height);
    const pos = widget.getPosition();
    const fixed = clampPos(pos.x, pos.y, next.width, next.height);
    if (fixed.x !== pos.x || fixed.y !== pos.y)
      widget.moveTo(fixed.x, fixed.y);
    savePrefs({ ...prefs, ...fixed });
    paint();
    shell.querySelector("button[data-act]")?.focus();
  }
  function request() {
    chatId = ctx.getActiveChat().chatId;
    if (!chatId) {
      last = null;
      emptyHtml = renderEmpty("Open a chat to see its ledger.");
      paint();
      return;
    }
    send({ type: "ledger:get", chatId, turn: viewTurn });
  }
  function show(msg) {
    hider.setEnabled(msg.settings.hideInChat);
    hider.rescan();
    if (msg.chatId !== chatId)
      return;
    last = msg;
    emptyHtml = msg.totalTurns === 0 ? renderEmpty("No tracker blocks in this chat yet. They appear after the first reply with a <ledger> footer or a full GM's Notebook / \uD83D\uDC9A block.") : null;
    paint();
  }
  const offBackend = ctx.onBackendMessage((raw) => {
    if (disposed)
      return;
    const msg = raw;
    if (msg.type === "ledger:state")
      show(msg);
    else if (msg.type === "ledger:changed" && msg.chatId === chatId)
      request();
    else if (msg.type === "ledger:settings") {
      hider.setEnabled(msg.settings.hideInChat);
      request();
    } else if (msg.type === "ledger:error") {
      emptyHtml = renderEmpty(`Ledger error: ${msg.message}`);
      paint();
    }
  });
  const onClick = (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn)
      return;
    const act = btn.dataset.act;
    if (act === "expand")
      return setCollapsed(false);
    if (act === "collapse")
      return setCollapsed(true);
    if (act === "tab") {
      prefs.tab = btn.dataset.tab ?? "bonds";
      savePrefs(prefs);
      paint();
      shell.querySelector(`button[data-tab="${prefs.tab}"]`)?.focus();
      shell.querySelector(".lgr-w__body")?.scrollTo?.(0, 0);
      return;
    }
    if (!last)
      return;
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
  const onInput = (e) => {
    const input = e.target;
    if (!input.matches("input[data-filter]"))
      return;
    filter = input.value;
    applyFilter(shell, filter);
  };
  const onChange = (e) => {
    const input = e.target;
    const key = input.dataset.setting;
    if (!key)
      return;
    const value = input.type === "checkbox" ? input.checked : Number(input.value);
    send({ type: "ledger:settings", patch: { [key]: value } });
  };
  shell.addEventListener("click", onClick);
  shell.addEventListener("change", onChange);
  shell.addEventListener("input", onInput);
  const offs = [
    offBackend,
    widget.onDragEnd((pos) => savePrefs({ ...prefs, x: pos.x, y: pos.y }))
  ];
  for (const event of ["CHAT_SWITCHED", "GENERATION_ENDED", "MESSAGE_SWIPED", "MESSAGE_DELETED", "MESSAGE_EDITED"]) {
    try {
      offs.push(ctx.events.on(event, () => {
        if (event === "CHAT_SWITCHED")
          viewTurn = undefined;
        request();
      }));
    } catch {}
  }
  paint();
  request();
  return () => {
    disposed = true;
    for (const off of offs)
      off();
    hider.stop();
    shell.removeEventListener("click", onClick);
    shell.removeEventListener("change", onChange);
    shell.removeEventListener("input", onInput);
    widget.destroy();
  };
}
export {
  pillText,
  setup
};
