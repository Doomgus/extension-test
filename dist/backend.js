// @bun
// src/shared/bonds.ts
var BOND_MIN = -10;
var BOND_MAX = 20;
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
function pairKey(a, b) {
  return `${a}\u2194${b}`;
}
function samePair(bond, a, b) {
  return bond.a === a && bond.b === b || bond.a === b && bond.b === a;
}
function newBond(a, b) {
  return {
    key: pairKey(a, b),
    a,
    b,
    tropesA: [],
    tropesB: [],
    bond: 0,
    sparks: 0,
    grudge: 0,
    rom: false,
    families: [],
    needsRepair: false,
    foeRepairUsed: false,
    obsessive: false
  };
}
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
function hasTrope(b, code) {
  return b.tropesA.includes(code) || b.tropesB.includes(code);
}
function clampBond(b) {
  let max = BOND_MAX;
  let min = BOND_MIN;
  if (b.families.includes("obst"))
    max = Math.min(max, 11);
  if (b.families.includes("fate"))
    min = Math.max(min, -1);
  b.bond = Math.max(min, Math.min(max, b.bond));
}
function validCodes(list, allowed, max, warn, where) {
  const ok = list.filter((c) => {
    if (allowed.has(c))
      return true;
    warn(`${where}: unknown code "${c}" ignored`);
    return false;
  });
  if (ok.length > max)
    warn(`${where}: more than ${max} codes, kept the first ${max}`);
  return [...new Set(ok)].slice(0, max);
}
function applyBondChange(b, c, warn) {
  const flip = b.a === c.b && b.b === c.a;
  const tA = flip ? c.tropesB : c.tropesA;
  const tB = flip ? c.tropesA : c.tropesB;
  if (tA)
    b.tropesA = validCodes(tA, TROPES, 2, warn, `${b.a} tropes`);
  if (tB)
    b.tropesB = validCodes(tB, TROPES, 2, warn, `${b.b} tropes`);
  if (c.families)
    b.families = validCodes(c.families, FAMILIES, 2, warn, `${b.key} family`);
  if (c.rom !== undefined)
    b.rom = c.rom;
  if (c.absolute) {
    if (c.repair) {
      b.needsRepair = false;
      b.obsessive = false;
    }
    [b.bond, b.sparks, b.grudge] = c.absolute;
    b.sparks = Math.max(0, b.sparks);
    b.grudge = Math.max(0, b.grudge);
    clampBond(b);
    return;
  }
  const before = b.bond;
  if (c.repair) {
    if (b.families.includes("foe") && b.grudge > 0 && !b.foeRepairUsed) {
      b.sparks += 2;
      b.foeRepairUsed = true;
    }
    b.grudge = 0;
    b.needsRepair = false;
    b.obsessive = false;
  }
  if (c.grudge) {
    b.grudge = Math.max(0, b.grudge + c.grudge);
    if (b.families.includes("foe"))
      b.grudge = Math.min(3, b.grudge);
  }
  if (c.sparks) {
    let s = c.sparks;
    const cap = c.milestone ? 4 : b.grudge >= 3 ? 1 : 2;
    if (s > cap) {
      warn(`${b.key}: Sparks +${s} capped to +${cap}${c.milestone ? " (milestone)" : ""}`);
      s = cap;
    }
    b.sparks = Math.max(0, b.sparks + s);
  }
  if (c.bond)
    b.bond += c.bond;
  if (c.betray && b.bond >= 12)
    b.bond -= 3;
  if (b.grudge >= 5) {
    if (hasTrope(b, "yan"))
      b.obsessive = true;
    else
      b.bond -= 1;
    b.grudge = 0;
  }
  clampBond(b);
  if (before - b.bond >= 2)
    b.needsRepair = true;
  const t = threshold(b);
  if (b.sparks >= t) {
    if (b.needsRepair) {
      warn(`${b.key}: Sparks reached ${t} but BOND is locked until a sincere repair`);
    } else {
      b.bond += 1;
      b.sparks = 0;
      clampBond(b);
    }
  }
}
function mergeChanges(changes) {
  const out = { a: changes[0].a, b: changes[0].b };
  for (const c of changes) {
    const flip = c.a === out.b && c.b === out.a;
    const tA = flip ? c.tropesB : c.tropesA;
    const tB = flip ? c.tropesA : c.tropesB;
    if (tA)
      out.tropesA = tA;
    if (tB)
      out.tropesB = tB;
    if (c.families)
      out.families = c.families;
    if (c.rom !== undefined)
      out.rom = c.rom;
    if (c.absolute)
      out.absolute = c.absolute;
    if (c.sparks)
      out.sparks = (out.sparks ?? 0) + c.sparks;
    if (c.grudge)
      out.grudge = (out.grudge ?? 0) + c.grudge;
    if (c.bond)
      out.bond = (out.bond ?? 0) + c.bond;
    out.milestone ||= c.milestone;
    out.repair ||= c.repair;
    out.betray ||= c.betray;
  }
  return out;
}
function formatBond(b) {
  const side = (h, t) => t.length ? `${h}(${t.join(",")})` : h;
  const sign = b.bond > 0 ? `+${b.bond}` : `${b.bond}`;
  let s = `${side(b.a, b.tropesA)}\u2194${side(b.b, b.tropesB)} ${sign}/${b.sparks}/${b.grudge}`;
  if (b.rom)
    s += " rom";
  if (b.families.length)
    s += ` [${b.families.join(",")}]`;
  return s;
}

// src/shared/parse.ts
var DETAILS_RE = /<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
var LEDGER_TAG_RE = /<ledger\b[^>]*>([\s\S]*?)<\/ledger>/gi;
function classifySummary(summary) {
  const s = summary.replace(/<[^>]+>/g, "").trim();
  if (/\u0394|\bdelta\b/i.test(s) && /\uD83D\uDCD3|\uD83D\uDC9A|ledger/i.test(s))
    return "delta";
  if (/GM[\u2019'`]?S?\s*NOTEBOOK/i.test(s))
    return "notebook";
  if (s.includes("\uD83D\uDC9A"))
    return "bonds";
  return null;
}
function findBlocks(text) {
  const out = [];
  for (const m of text.matchAll(DETAILS_RE)) {
    const type = classifySummary(m[1] ?? "");
    if (!type)
      continue;
    out.push({ type, start: m.index, end: m.index + m[0].length, body: m[2] ?? "" });
  }
  for (const m of text.matchAll(LEDGER_TAG_RE)) {
    out.push({ type: "delta", start: m.index, end: m.index + m[0].length, body: m[1] ?? "" });
  }
  return out.sort((x, y) => x.start - y.start);
}
function stripBlocks(text) {
  const blocks = findBlocks(text);
  if (!blocks.length)
    return text;
  let out = "";
  let pos = 0;
  for (const b of blocks) {
    if (b.start < pos)
      continue;
    out += text.slice(pos, b.start);
    pos = b.end;
  }
  out += text.slice(pos);
  return out.replace(/\n{3,}/g, `

`).trimEnd();
}
function splitLines(body) {
  return body.split(/<br\s*\/?>|\r?\n/i).map((l) => l.replace(/<\/?(?:p|div|span|b|i|em|strong|code)\b[^>]*>/gi, "")).map((l) => l.replace(/^\s*(?:[*\u2022\u00B7]|-(?=\s))\s*/, "").trim()).filter((l) => l.length > 0 && l !== "\u2205");
}
var KIND_WORDS = {
  R: "R",
  REMINDER: "R",
  T: "T",
  THREAD: "T",
  PLOT: "T",
  D: "D",
  DEBUG: "D",
  CHECK: "D"
};
function legacyNote(line) {
  const m = line.match(/^\[([A-Za-z]+)\]\s*:?\s*(.*)$/);
  if (!m)
    return null;
  const kind = KIND_WORDS[m[1].toUpperCase()];
  if (!kind || !m[2])
    return null;
  return { kind, text: m[2].trim() };
}
function paletteEntries(list) {
  const ops = [];
  for (const part of list.split(/[,;]/)) {
    const m = part.trim().match(/^([^\s=:]+)\s*[=:]\s*(.+)$/);
    if (m)
      ops.push({ op: "palette.set", handle: m[1], value: m[2].trim() });
  }
  return ops;
}
var ARROW = "(?:\u2194|<->|<>|\u27F7)";
var HANDLE = "([^\\s()\\[\\]\u2194<>,]+)";
var PAIR_RE = new RegExp(`^${HANDLE}(?:\\(([^)]*)\\))?\\s*${ARROW}\\s*${HANDLE}(?:\\(([^)]*)\\))?\\s*(.*)$`);
function codes(list) {
  if (list === undefined)
    return;
  return list.split(/[,\s]+/).map((c) => c.trim().toLowerCase()).filter(Boolean);
}
function parsePair(line) {
  const m = line.trim().match(PAIR_RE);
  if (!m)
    return null;
  const change = { a: m[1], b: m[3], tropesA: codes(m[2]), tropesB: codes(m[4]) };
  let rest = m[5] ?? "";
  const fams = [];
  let sawFamilies = false;
  rest = rest.replace(/\[([^\]]*)\]/g, (_, inner) => {
    sawFamilies = true;
    fams.push(...inner.split(/[,\s]+/).map((f) => f.trim().toLowerCase()).filter(Boolean));
    return " ";
  });
  if (sawFamilies)
    change.families = fams;
  rest = rest.replace(/\([^)]*\)/g, " ").replace(/(?:\/\/|\u2014|\u2013).*$/, " ");
  for (const raw of rest.split(/\s+/).filter(Boolean)) {
    const tok = raw.replace(/[;,.]+$/, "");
    let t;
    if (t = tok.match(/^=?([+-]?\d+)\/([+-]?\d+)\/([+-]?\d+)$/)) {
      change.absolute = [Number(t[1]), Number(t[2]), Number(t[3])];
    } else if (t = tok.match(/^(s|sp|sparks?)([+-]\d+)$/i)) {
      change.sparks = (change.sparks ?? 0) + Number(t[2]);
    } else if (t = tok.match(/^(g|grudge)([+-]\d+)$/i)) {
      change.grudge = (change.grudge ?? 0) + Number(t[2]);
    } else if (t = tok.match(/^(b|bond)([+-]\d+)$/i)) {
      change.bond = (change.bond ?? 0) + Number(t[2]);
    } else if (/^(!|milestone)$/i.test(tok))
      change.milestone = true;
    else if (/^repair(ed)?$/i.test(tok))
      change.repair = true;
    else if (/^betray(al|ed)?$/i.test(tok))
      change.betray = true;
    else if (/^rom$/i.test(tok))
      change.rom = true;
    else if (/^-rom$/i.test(tok))
      change.rom = false;
  }
  return change;
}
function splitPairs(body) {
  const flat = splitLines(body).join(",");
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of flat) {
    if (ch === "(" || ch === "[")
      depth++;
    if (ch === ")" || ch === "]")
      depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim())
        out.push(cur.trim());
      cur = "";
    } else
      cur += ch;
  }
  if (cur.trim())
    out.push(cur.trim());
  return out;
}
function parseDeltaLine(line) {
  let m;
  if (m = line.match(/^\+\s*([RTD])\s*[:\]]?\s+(.+)$/))
    return [{ op: "note.add", kind: m[1], text: m[2].trim() }];
  if (m = line.match(/^~\s*([RTD]\d+)\s*:?\s*(.+)$/i))
    return [{ op: "note.edit", id: m[1].toUpperCase(), text: m[2].trim() }];
  if (m = line.match(/^-\s*([RTD]\d+)\b/i))
    return [{ op: "note.drop", id: m[1].toUpperCase() }];
  if (m = line.match(/^-\s*B\s+(.+)$/)) {
    const p = parsePair(m[1]);
    return p ? [{ op: "bond.drop", a: p.a, b: p.b }] : [];
  }
  if (m = line.match(/^B\s+(.+)$/)) {
    const p = parsePair(m[1]);
    return p ? [{ op: "bond", change: p }] : [];
  }
  if (m = line.match(/^P\s+(.+)$/))
    return paletteEntries(m[1]);
  if (m = line.match(/^Palette\s*:\s*(.+)$/i))
    return paletteEntries(m[1]);
  if (m = line.match(/^H\s+(.+)$/))
    return [{ op: "scene.set", key: "hour", value: m[1].trim() }];
  if (m = line.match(/^S\s+-\s*(.+)$/))
    return [{ op: "scene.drop", key: m[1].trim().toLowerCase() }];
  if (m = line.match(/^S\s+([^:=]+?)\s*[:=]\s*(.+)$/))
    return [{ op: "scene.set", key: m[1].trim().toLowerCase(), value: m[2].trim() }];
  if (m = line.match(/^I\s+\+\s*(.+)$/))
    return [{ op: "inv.add", item: m[1].trim() }];
  if (m = line.match(/^I\s+-\s*(.+)$/))
    return [{ op: "inv.drop", item: m[1].trim() }];
  const legacy = legacyNote(line);
  if (legacy) {
    const pal = legacy.text.match(/^Palette\s*:\s*(.+)$/i);
    if (pal)
      return paletteEntries(pal[1]);
    return [{ op: "note.add", kind: legacy.kind, text: legacy.text }];
  }
  return [];
}
function parseBlock(block) {
  if (block.type === "delta")
    return splitLines(block.body).flatMap(parseDeltaLine);
  if (block.type === "notebook") {
    const ops = [];
    const notes = [];
    for (const line of splitLines(block.body)) {
      const n = legacyNote(line);
      if (!n)
        continue;
      const pal = n.text.match(/^Palette\s*:\s*(.+)$/i);
      if (pal)
        ops.push(...paletteEntries(pal[1]));
      else
        notes.push(n);
    }
    return [{ op: "notes.replace", notes }, ...ops];
  }
  const changes = splitPairs(block.body).map(parsePair).filter((c) => !!c);
  return [{ op: "bonds.replace", changes }];
}
function parseMessage(text) {
  const blocks = findBlocks(text);
  if (!blocks.length)
    return null;
  return blocks.flatMap(parseBlock);
}

// src/shared/engine.ts
function emptyState() {
  return {
    turn: 0,
    notes: [],
    counters: { R: 1, T: 1, D: 1 },
    palette: {},
    scene: {},
    inventory: [],
    bonds: [],
    warnings: []
  };
}
var KIND_RANK = { D: 0, T: 1, R: 2 };
function addNote(s, kind, text) {
  const id = `${kind}${s.counters[kind]++}`;
  s.notes.push({ id, kind, text, bornTurn: s.turn, touchedTurn: s.turn });
}
function prune(s, maxNotes) {
  while (s.notes.length > maxNotes) {
    const pool = s.notes.some((n) => n.kind !== "R") ? s.notes.filter((n) => n.kind !== "R") : s.notes;
    const victim = [...pool].sort((x, y) => x.touchedTurn - y.touchedTurn || KIND_RANK[x.kind] - KIND_RANK[y.kind])[0];
    s.notes = s.notes.filter((n) => n !== victim);
    s.warnings.push(`#${s.turn}: notebook over ${maxNotes} notes, pruned ${victim.id}`);
  }
}
function applyTurn(s, ops, maxNotes, countTurn = true) {
  if (countTurn)
    s.turn += 1;
  const tag = countTurn ? `#${s.turn}` : `#${s.turn} edit`;
  const warn = (m) => s.warnings.push(`${tag}: ${m}`);
  const bondOps = new Map;
  for (const op of ops) {
    switch (op.op) {
      case "note.add":
        addNote(s, op.kind, op.text);
        break;
      case "note.edit": {
        const n = s.notes.find((x) => x.id === op.id);
        if (!n)
          warn(`edit of unknown note ${op.id}`);
        else {
          n.text = op.text;
          n.touchedTurn = s.turn;
        }
        break;
      }
      case "note.drop":
        if (!s.notes.some((x) => x.id === op.id))
          warn(`drop of unknown note ${op.id}`);
        s.notes = s.notes.filter((x) => x.id !== op.id);
        break;
      case "notes.replace":
        s.notes = [];
        s.counters = { R: 1, T: 1, D: 1 };
        for (const n of op.notes)
          addNote(s, n.kind, n.text);
        break;
      case "palette.set":
        s.palette[op.handle] = op.value;
        break;
      case "scene.set":
        s.scene[op.key] = op.value;
        break;
      case "scene.drop":
        delete s.scene[op.key];
        break;
      case "inv.add":
        s.inventory.push(op.item);
        break;
      case "inv.drop": {
        const want = op.item.toLowerCase();
        const i = s.inventory.findIndex((x) => x.toLowerCase() === want || x.toLowerCase().startsWith(want));
        if (i < 0)
          warn(`inventory drop of missing item "${op.item}"`);
        else
          s.inventory.splice(i, 1);
        break;
      }
      case "bond": {
        const c = op.change;
        const existing = [...bondOps.keys()].find((k) => {
          const [a, b] = k.split("\u2194");
          return a === c.a && b === c.b || a === c.b && b === c.a;
        });
        const key = existing ?? `${c.a}\u2194${c.b}`;
        bondOps.set(key, [...bondOps.get(key) ?? [], c]);
        break;
      }
      case "bond.drop":
        s.bonds = s.bonds.filter((b) => !samePair(b, op.a, op.b));
        break;
      case "bonds.replace":
        s.bonds = [];
        bondOps.clear();
        for (const c of op.changes) {
          const b = newBond(c.a, c.b);
          applyBondChange(b, { ...c, absolute: c.absolute ?? [0, 0, 0] }, warn);
          s.bonds.push(b);
        }
        break;
    }
  }
  for (const changes of bondOps.values()) {
    const merged = mergeChanges(changes);
    let b = s.bonds.find((x) => samePair(x, merged.a, merged.b));
    if (!b) {
      b = newBond(merged.a, merged.b);
      s.bonds.push(b);
    }
    applyBondChange(b, merged, warn);
  }
  prune(s, maxNotes);
}
function editOps(e) {
  return e.lines.flatMap(parseDeltaLine);
}
function anchorEdits(messages, edits) {
  const out = new Map;
  for (const e of [...edits].sort((x, y) => x.at - y.at)) {
    let pos = e.after ? messages.findIndex((m) => m.id === e.after) : -1;
    if (pos < 0) {
      pos = -1;
      messages.forEach((m, i) => {
        if ((m.index ?? i) <= e.afterIndex)
          pos = i;
      });
    }
    out.set(pos, [...out.get(pos) ?? [], e]);
  }
  return out;
}
function fold(messages, maxNotes, upToTurn, edits = []) {
  const state = emptyState();
  const turnMessages = [];
  const anchored = anchorEdits(messages, edits);
  const applyEdits = (pos) => {
    for (const e of anchored.get(pos) ?? [])
      applyTurn(state, editOps(e), maxNotes, false);
  };
  applyEdits(-1);
  for (let i = 0;i < messages.length; i++) {
    if (upToTurn !== undefined && state.turn >= upToTurn)
      break;
    const ops = parseMessage(messages[i].text);
    if (ops) {
      applyTurn(state, ops, maxNotes);
      turnMessages.push(messages[i].id);
    }
    applyEdits(i);
  }
  return { state, turnMessages };
}
var SYNTAX_SHEET = [
  "Footer format: write ONLY what changed this reply, inside <ledger> \u2026 </ledger> (hidden from the reader), one change per line:",
  "+T <thread> | +R <reminder> | +D <check>   add a note (ids are assigned for you)",
  "~T3 <new text>   rewrite note T3 | -T3   drop note T3 (resolved / satisfied)",
  "H 21:40 | S <key>: <value> | S -<key>   scene values (hour, location, sleep debt, false beliefs)",
  "I +<item> | I -<item>   inventory \xB7 P <Handle>=<#hex> Reg<N> <Wit>   new palette entry",
  "B A\u2194B s+1 g+1   Sparks/Grudge this turn; add ! for a milestone, repair, betray, rom, [family], A(trope) when set or changed",
  "Never reprint the notebook or the \uD83D\uDC9A block. Unchanged things are omitted. Nothing changed \u2192 no footer."
].join(`
`);
function renderCurrentInfo(s, includeSyntax) {
  const lines = [];
  lines.push(`[LEDGER \xB7 Current Info \xB7 after turn #${s.turn} \xB7 authoritative state, kept by the extension]`);
  lines.push("\uD83D\uDCD3 GM'S NOTEBOOK");
  const byKind = (k) => s.notes.filter((n) => n.kind === k);
  for (const k of ["R", "T", "D"]) {
    const list = byKind(k);
    if (list.length)
      for (const n of list)
        lines.push(`${n.id} ${n.text}`);
    else
      lines.push(`[${k}] \u2205`);
  }
  const pal = Object.entries(s.palette);
  if (pal.length)
    lines.push(`Palette: ${pal.map(([h, v]) => `${h}=${v}`).join(", ")}`);
  const scene = Object.entries(s.scene);
  if (scene.length)
    lines.push(`Scene: ${scene.map(([k, v]) => `${k}: ${v}`).join(" \xB7 ")}`);
  if (s.inventory.length)
    lines.push(`Inventory: ${s.inventory.join("; ")}`);
  lines.push("\uD83D\uDC9A BONDS (BOND/Sparks/Grudge \xB7 Sparks needed for next BOND \xB7 tier)");
  if (!s.bonds.length)
    lines.push("\u2205");
  for (const b of s.bonds) {
    const notes = [`next at ${threshold(b)}`, tierLabel(b.bond, b.rom)];
    if (b.needsRepair)
      notes.push("climb locked until sincere repair");
    if (b.obsessive)
      notes.push("obsessive");
    lines.push(`${formatBond(b)} \xB7 ${notes.join(" \xB7 ")}`);
  }
  if (includeSyntax)
    lines.push("", SYNTAX_SHEET);
  return lines.join(`
`);
}

// src/shared/prompt.ts
function textOf(content) {
  if (typeof content === "string")
    return content;
  return content.map((p) => ("text" in p) && typeof p.text === "string" ? p.text : "").join("");
}
function stripContent(content) {
  if (typeof content === "string")
    return stripBlocks(content);
  return content.map((p) => ("text" in p) && typeof p.text === "string" ? { ...p, text: stripBlocks(p.text) } : p);
}
function stripHistory(messages, settings) {
  if (!settings.stripHistory)
    return messages;
  let keep = Math.max(0, settings.keepRecentBlocks);
  const out = [...messages];
  for (let i = out.length - 1;i >= 0; i--) {
    const m = out[i];
    if (!m.__isChatHistory)
      continue;
    if (!findBlocks(textOf(m.content)).length)
      continue;
    if (keep > 0) {
      keep--;
      continue;
    }
    out[i] = { ...m, content: stripContent(m.content) };
  }
  return out;
}
function injectCurrentInfo(messages, info, depth) {
  const history = [];
  messages.forEach((m, i) => m.__isChatHistory && history.push(i));
  let index;
  if (!history.length)
    index = Math.max(0, messages.length - 1);
  else {
    const d = Math.max(0, Math.min(depth, history.length));
    index = d === 0 ? history[history.length - 1] + 1 : history[history.length - d];
  }
  const out = [...messages];
  out.splice(index, 0, { role: "system", content: info });
  return { messages: out, index };
}

// src/shared/types.ts
var DEFAULT_SETTINGS = {
  stripHistory: true,
  keepRecentBlocks: 0,
  injectCurrentInfo: true,
  injectDepth: 1,
  includeSyntax: true,
  maxNotes: 15,
  hideInChat: true
};

// src/backend.ts
var SETTINGS_PATH = "settings.json";
function sanitize(raw) {
  const s = { ...DEFAULT_SETTINGS, ...raw ?? {} };
  return {
    stripHistory: !!s.stripHistory,
    keepRecentBlocks: Math.max(0, Math.min(20, Math.trunc(Number(s.keepRecentBlocks) || 0))),
    injectCurrentInfo: !!s.injectCurrentInfo,
    injectDepth: Math.max(0, Math.min(50, Math.trunc(Number(s.injectDepth) || 0))),
    includeSyntax: !!s.includeSyntax,
    maxNotes: Math.max(3, Math.min(60, Math.trunc(Number(s.maxNotes) || DEFAULT_SETTINGS.maxNotes))),
    hideInChat: !!s.hideInChat
  };
}
async function loadSettings(userId) {
  try {
    return sanitize(await spindle.userStorage.getJson(SETTINGS_PATH, { fallback: DEFAULT_SETTINGS, userId }));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
async function saveSettings(patch, userId) {
  const next = sanitize({ ...await loadSettings(userId), ...patch });
  await spindle.userStorage.setJson(SETTINGS_PATH, next, { userId });
  return next;
}
var MAX_EDITS = 500;
var editsPath = (chatId) => `edits/${chatId.replace(/[^A-Za-z0-9_-]/g, "_")}.json`;
async function loadEdits(chatId, userId) {
  try {
    const raw = await spindle.userStorage.getJson(editsPath(chatId), { fallback: [], userId });
    return Array.isArray(raw) ? raw.filter((e) => e && typeof e.id === "string" && Array.isArray(e.lines)) : [];
  } catch {
    return [];
  }
}
async function saveEdits(chatId, edits, userId) {
  await spindle.userStorage.setJson(editsPath(chatId), edits.slice(-MAX_EDITS), { userId });
}
function cleanLines(lines) {
  if (!Array.isArray(lines))
    throw new Error("No changes to apply.");
  const out = lines.map((l) => String(l).replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!out.length)
    throw new Error("No changes to apply.");
  for (const l of out)
    if (!parseDeltaLine(l).length)
      throw new Error(`Couldn't read "${l}".`);
  return out;
}
async function sourceMessages(chatId, excludeMessageId) {
  const lean = (spindle.host?.capabilities?.["chat-lean-messages-v1"] ?? 0) >= 1;
  const all = lean ? await spindle.chat.getMessages(chatId, { light: true, includeExtra: false }) : await spindle.chat.getMessages(chatId);
  const sorted = [...all].sort((x, y) => x.index_in_chat - y.index_in_chat);
  const cut = excludeMessageId ? sorted.findIndex((m) => m.id === excludeMessageId) : -1;
  const kept = cut >= 0 ? sorted.slice(0, cut) : sorted;
  return kept.map((m) => ({ id: m.id, index: m.index_in_chat, text: typeof m.content === "string" ? m.content : "" }));
}
spindle.registerInterceptor(async (messages, ctx) => {
  const settings = await loadSettings(ctx.userId);
  if (!settings.stripHistory && !settings.injectCurrentInfo)
    return messages;
  let out = stripHistory(messages, settings);
  if (!settings.injectCurrentInfo)
    return out;
  const [source, edits] = await Promise.all([sourceMessages(ctx.chatId, ctx.excludeMessageId), loadEdits(ctx.chatId, ctx.userId)]);
  const { state } = fold(source, settings.maxNotes, undefined, edits);
  const info = renderCurrentInfo(state, settings.includeSyntax);
  const injected = injectCurrentInfo(out, info, settings.injectDepth);
  return {
    messages: injected.messages,
    breakdown: [{ messageIndex: injected.index, name: "Ledger \xB7 Current Info" }]
  };
}, { priority: 60 });
function reply(payload, userId) {
  spindle.sendToFrontend(payload, userId);
}
async function sendState(chatId, requestedTurn, userId) {
  const [settings, source, edits] = await Promise.all([loadSettings(userId), sourceMessages(chatId), loadEdits(chatId, userId)]);
  const full = fold(source, settings.maxNotes, undefined, edits);
  const total = full.state.turn;
  const turn = requestedTurn === undefined || requestedTurn >= total ? total : Math.max(0, requestedTurn);
  const view = turn === total ? full : fold(source, settings.maxNotes, turn, edits);
  reply({
    type: "ledger:state",
    chatId,
    turn,
    totalTurns: total,
    state: view.state,
    messageId: turn > 0 ? full.turnMessages[turn - 1] ?? null : null,
    currentInfo: renderCurrentInfo(view.state, false),
    settings,
    edits
  }, userId);
}
async function newId() {
  if (!spindle.uuid || !(spindle.host?.capabilities?.["uuid-v1"] ?? 0)) {
    throw new Error("This Lumiverse version can't create ids for edits. Update Lumiverse to edit the ledger.");
  }
  return spindle.uuid.v7();
}
spindle.onFrontendMessage(async (raw, userId) => {
  const msg = raw;
  try {
    if (msg?.type === "ledger:get") {
      await sendState(msg.chatId, msg.turn, userId);
    } else if (msg?.type === "ledger:edit") {
      const lines = cleanLines(msg.lines);
      const [source, edits] = await Promise.all([sourceMessages(msg.chatId), loadEdits(msg.chatId, userId)]);
      const last = source.at(-1);
      edits.push({ id: await newId(), after: last?.id ?? null, afterIndex: last?.index ?? -1, lines, at: Date.now() });
      await saveEdits(msg.chatId, edits, userId);
      await sendState(msg.chatId, undefined, userId);
    } else if (msg?.type === "ledger:undo") {
      const edits = await loadEdits(msg.chatId, userId);
      await saveEdits(msg.chatId, edits.filter((e) => e.id !== msg.id), userId);
      await sendState(msg.chatId, undefined, userId);
    } else if (msg?.type === "ledger:settings") {
      const settings = await saveSettings(msg.patch ?? {}, userId);
      reply({ type: "ledger:settings", settings }, userId);
    }
  } catch (err) {
    reply({ type: "ledger:error", message: err instanceof Error ? err.message : String(err) }, userId);
  }
});
function chatIdOf(payload) {
  const p = payload;
  return p?.chatId ?? p?.chat_id ?? p?.message?.chat_id ?? null;
}
for (const event of ["MESSAGE_SENT", "MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED", "CHAT_CHANGED"]) {
  spindle.on(event, (payload, userId) => {
    const chatId = chatIdOf(payload);
    if (chatId)
      reply({ type: "ledger:changed", chatId }, userId);
  });
}
