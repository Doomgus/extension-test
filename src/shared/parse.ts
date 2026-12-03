import type { BondChange, FoundBlock, NoteKind, Op } from "./types";

/**
 * Tracker blocks the extension understands:
 *  - delta:    <details><summary>📓 Δ</summary> …change lines… </details>  (also "💚 Δ", "LEDGER Δ", or <ledger>…</ledger>)
 *  - notebook: legacy full <details><summary>📓 GM'S NOTEBOOK · #N</summary> … </details>  (treated as a snapshot)
 *  - bonds:    legacy full <details><summary>💚</summary> … </details>  (treated as a snapshot)
 */
const DETAILS_RE = /<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
const LEDGER_TAG_RE = /<ledger\b[^>]*>([\s\S]*?)<\/ledger>/gi;

export function classifySummary(summary: string): FoundBlock["type"] | null {
  const s = summary.replace(/<[^>]+>/g, "").trim();
  if (/Δ|\bdelta\b/i.test(s) && (/📓|💚|ledger/i.test(s))) return "delta";
  if (/GM[’'`]?S?\s*NOTEBOOK/i.test(s)) return "notebook";
  if (s.includes("💚")) return "bonds";
  return null;
}

export function findBlocks(text: string): FoundBlock[] {
  const out: FoundBlock[] = [];
  for (const m of text.matchAll(DETAILS_RE)) {
    const type = classifySummary(m[1] ?? "");
    if (!type) continue;
    out.push({ type, start: m.index!, end: m.index! + m[0].length, body: m[2] ?? "" });
  }
  for (const m of text.matchAll(LEDGER_TAG_RE)) {
    out.push({ type: "delta", start: m.index!, end: m.index! + m[0].length, body: m[1] ?? "" });
  }
  return out.sort((x, y) => x.start - y.start);
}

/** Remove every tracker block from a message, tidying the blank lines left behind. */
export function stripBlocks(text: string): string {
  const blocks = findBlocks(text);
  if (!blocks.length) return text;
  let out = "";
  let pos = 0;
  for (const b of blocks) {
    if (b.start < pos) continue; // overlapping match (e.g. <ledger> inside <details>)
    out += text.slice(pos, b.start);
    pos = b.end;
  }
  out += text.slice(pos);
  return out.replace(/\n{3,}/g, "\n\n").trimEnd();
}

function splitLines(body: string): string[] {
  return body
    .split(/<br\s*\/?>|\r?\n/i)
    .map((l) => l.replace(/<\/?(?:p|div|span|b|i|em|strong|code)\b[^>]*>/gi, ""))
    .map((l) => l.replace(/^\s*(?:[*•·]|-(?=\s))\s*/, "").trim())
    .filter((l) => l.length > 0 && l !== "∅");
}

const KIND_WORDS: Record<string, NoteKind> = {
  R: "R", REMINDER: "R", T: "T", THREAD: "T", PLOT: "T", D: "D", DEBUG: "D", CHECK: "D",
};

/** "[R] text" / "[THREAD] text" as used by the legacy notebook. */
function legacyNote(line: string): { kind: NoteKind; text: string } | null {
  const m = line.match(/^\[([A-Za-z]+)\]\s*:?\s*(.*)$/);
  if (!m) return null;
  const kind = KIND_WORDS[m[1]!.toUpperCase()];
  if (!kind || !m[2]) return null;
  return { kind, text: m[2].trim() };
}

function paletteEntries(list: string): Op[] {
  const ops: Op[] = [];
  for (const part of list.split(/[,;]/)) {
    const m = part.trim().match(/^([^\s=:]+)\s*[=:]\s*(.+)$/);
    if (m) ops.push({ op: "palette.set", handle: m[1]!, value: m[2]!.trim() });
  }
  return ops;
}

const ARROW = "(?:↔|<->|<>|⟷)";
const HANDLE = "([^\\s()\\[\\]↔<>,]+)";
const PAIR_RE = new RegExp(`^${HANDLE}(?:\\(([^)]*)\\))?\\s*${ARROW}\\s*${HANDLE}(?:\\(([^)]*)\\))?\\s*(.*)$`);

function codes(list: string | undefined): string[] | undefined {
  if (list === undefined) return undefined;
  return list.split(/[,\s]+/).map((c) => c.trim().toLowerCase()).filter(Boolean);
}

/** Parse "Elen(tsun)↔JohDav(yan,kuu) +6/3/0 rom [pine]" or a delta like "Elen↔JohDav s+2 g+1 !". */
export function parsePair(line: string): BondChange | null {
  const m = line.trim().match(PAIR_RE);
  if (!m) return null;
  const change: BondChange = { a: m[1]!, b: m[3]!, tropesA: codes(m[2]), tropesB: codes(m[4]) };
  let rest = m[5] ?? "";

  const fams: string[] = [];
  let sawFamilies = false;
  rest = rest.replace(/\[([^\]]*)\]/g, (_, inner: string) => {
    sawFamilies = true;
    fams.push(...inner.split(/[,\s]+/).map((f) => f.trim().toLowerCase()).filter(Boolean));
    return " ";
  });
  if (sawFamilies) change.families = fams;
  rest = rest.replace(/\([^)]*\)/g, " ").replace(/(?:\/\/|—|–).*$/, " ");

  for (const raw of rest.split(/\s+/).filter(Boolean)) {
    const tok = raw.replace(/[;,.]+$/, "");
    let t: RegExpMatchArray | null;
    if ((t = tok.match(/^=?([+-]?\d+)\/([+-]?\d+)\/([+-]?\d+)$/))) {
      change.absolute = [Number(t[1]), Number(t[2]), Number(t[3])];
    } else if ((t = tok.match(/^(s|sp|sparks?)([+-]\d+)$/i))) {
      change.sparks = (change.sparks ?? 0) + Number(t[2]);
    } else if ((t = tok.match(/^(g|grudge)([+-]\d+)$/i))) {
      change.grudge = (change.grudge ?? 0) + Number(t[2]);
    } else if ((t = tok.match(/^(b|bond)([+-]\d+)$/i))) {
      change.bond = (change.bond ?? 0) + Number(t[2]);
    } else if (/^(!|milestone)$/i.test(tok)) change.milestone = true;
    else if (/^repair(ed)?$/i.test(tok)) change.repair = true;
    else if (/^betray(al|ed)?$/i.test(tok)) change.betray = true;
    else if (/^rom$/i.test(tok)) change.rom = true;
    else if (/^-rom$/i.test(tok)) change.rom = false;
  }
  return change;
}

/** Split a legacy 💚 body into pair strings on top-level commas / line breaks. */
function splitPairs(body: string): string[] {
  const flat = splitLines(body).join(",");
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of flat) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function parseDeltaLine(line: string): Op[] {
  let m: RegExpMatchArray | null;
  if ((m = line.match(/^\+\s*([RTD])\s*[:\]]?\s+(.+)$/))) return [{ op: "note.add", kind: m[1] as NoteKind, text: m[2]!.trim() }];
  if ((m = line.match(/^~\s*([RTD]\d+)\s*:?\s*(.+)$/i))) return [{ op: "note.edit", id: m[1]!.toUpperCase(), text: m[2]!.trim() }];
  if ((m = line.match(/^-\s*([RTD]\d+)\b/i))) return [{ op: "note.drop", id: m[1]!.toUpperCase() }];
  if ((m = line.match(/^-\s*B\s+(.+)$/))) {
    const p = parsePair(m[1]!);
    return p ? [{ op: "bond.drop", a: p.a, b: p.b }] : [];
  }
  if ((m = line.match(/^B\s+(.+)$/))) {
    const p = parsePair(m[1]!);
    return p ? [{ op: "bond", change: p }] : [];
  }
  if ((m = line.match(/^P\s+(.+)$/))) return paletteEntries(m[1]!);
  if ((m = line.match(/^Palette\s*:\s*(.+)$/i))) return paletteEntries(m[1]!);
  if ((m = line.match(/^H\s+(.+)$/))) return [{ op: "scene.set", key: "hour", value: m[1]!.trim() }];
  if ((m = line.match(/^S\s+-\s*(.+)$/))) return [{ op: "scene.drop", key: m[1]!.trim().toLowerCase() }];
  if ((m = line.match(/^S\s+([^:=]+?)\s*[:=]\s*(.+)$/))) return [{ op: "scene.set", key: m[1]!.trim().toLowerCase(), value: m[2]!.trim() }];
  if ((m = line.match(/^I\s+\+\s*(.+)$/))) return [{ op: "inv.add", item: m[1]!.trim() }];
  if ((m = line.match(/^I\s+-\s*(.+)$/))) return [{ op: "inv.drop", item: m[1]!.trim() }];
  const legacy = legacyNote(line);
  if (legacy) {
    const pal = legacy.text.match(/^Palette\s*:\s*(.+)$/i);
    if (pal) return paletteEntries(pal[1]!);
    return [{ op: "note.add", kind: legacy.kind, text: legacy.text }];
  }
  return [];
}

export function parseBlock(block: FoundBlock): Op[] {
  if (block.type === "delta") return splitLines(block.body).flatMap(parseDeltaLine);

  if (block.type === "notebook") {
    const ops: Op[] = [];
    const notes: Array<{ kind: NoteKind; text: string }> = [];
    for (const line of splitLines(block.body)) {
      const n = legacyNote(line);
      if (!n) continue;
      const pal = n.text.match(/^Palette\s*:\s*(.+)$/i);
      if (pal) ops.push(...paletteEntries(pal[1]!));
      else notes.push(n);
    }
    return [{ op: "notes.replace", notes }, ...ops];
  }

  const changes = splitPairs(block.body).map(parsePair).filter((c): c is BondChange => !!c);
  return [{ op: "bonds.replace", changes }];
}

/** All ops in a message, in order. Returns null when the message carries no tracker block. */
export function parseMessage(text: string): Op[] | null {
  const blocks = findBlocks(text);
  if (!blocks.length) return null;
  return blocks.flatMap(parseBlock);
}
