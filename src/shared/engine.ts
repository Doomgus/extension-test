import { applyBondChange, formatBond, mergeChanges, newBond, samePair, threshold, tierLabel } from "./bonds";
import { parseDeltaLine, parseMessage } from "./parse";
import type { BondChange, LedgerState, ManualEdit, Note, NoteKind, Op } from "./types";

export function emptyState(): LedgerState {
  return {
    turn: 0, notes: [], counters: { R: 1, T: 1, D: 1 },
    palette: {}, scene: {}, inventory: [], bonds: [], warnings: [],
  };
}

const KIND_RANK: Record<NoteKind, number> = { D: 0, T: 1, R: 2 };

function addNote(s: LedgerState, kind: NoteKind, text: string): void {
  const id = `${kind}${s.counters[kind]++}`;
  s.notes.push({ id, kind, text, bornTurn: s.turn, touchedTurn: s.turn });
}

/** Drop the oldest, least relevant notes past the cap (Debug before Thread before Reminder). */
function prune(s: LedgerState, maxNotes: number): void {
  while (s.notes.length > maxNotes) {
    const pool = s.notes.some((n) => n.kind !== "R") ? s.notes.filter((n) => n.kind !== "R") : s.notes;
    const victim = [...pool].sort((x, y) => x.touchedTurn - y.touchedTurn || KIND_RANK[x.kind] - KIND_RANK[y.kind])[0]!;
    s.notes = s.notes.filter((n) => n !== victim);
    s.warnings.push(`#${s.turn}: notebook over ${maxNotes} notes, pruned ${victim.id}`);
  }
}

/**
 * Apply every op from one message as one ledger turn. Manual edits pass
 * `countTurn: false`: they change the state without adding a turn.
 */
export function applyTurn(s: LedgerState, ops: Op[], maxNotes: number, countTurn = true): void {
  if (countTurn) s.turn += 1;
  const tag = countTurn ? `#${s.turn}` : `#${s.turn} edit`;
  const warn = (m: string) => s.warnings.push(`${tag}: ${m}`);
  const bondOps = new Map<string, BondChange[]>();

  for (const op of ops) {
    switch (op.op) {
      case "note.add":
        addNote(s, op.kind, op.text);
        break;
      case "note.edit": {
        const n = s.notes.find((x) => x.id === op.id);
        if (!n) warn(`edit of unknown note ${op.id}`);
        else {
          n.text = op.text;
          n.touchedTurn = s.turn;
        }
        break;
      }
      case "note.drop":
        if (!s.notes.some((x) => x.id === op.id)) warn(`drop of unknown note ${op.id}`);
        s.notes = s.notes.filter((x) => x.id !== op.id);
        break;
      case "notes.replace":
        // A full notebook replaces everything, so numbering can start over.
        s.notes = [];
        s.counters = { R: 1, T: 1, D: 1 };
        for (const n of op.notes) addNote(s, n.kind, n.text);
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
        if (i < 0) warn(`inventory drop of missing item "${op.item}"`);
        else s.inventory.splice(i, 1);
        break;
      }
      case "bond": {
        const c = op.change;
        const existing = [...bondOps.keys()].find((k) => {
          const [a, b] = k.split("↔");
          return (a === c.a && b === c.b) || (a === c.b && b === c.a);
        });
        const key = existing ?? `${c.a}↔${c.b}`;
        bondOps.set(key, [...(bondOps.get(key) ?? []), c]);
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

export interface SourceMessage {
  id: string;
  text: string;
  /** index_in_chat; defaults to the array position. */
  index?: number;
}

/** Ops of a manual edit, parsed with the footer syntax. */
export function editOps(e: ManualEdit): Op[] {
  return e.lines.flatMap(parseDeltaLine);
}

/** Array position each edit follows (-1 = before every message). */
function anchorEdits(messages: SourceMessage[], edits: ManualEdit[]): Map<number, ManualEdit[]> {
  const out = new Map<number, ManualEdit[]>();
  for (const e of [...edits].sort((x, y) => x.at - y.at)) {
    let pos = e.after ? messages.findIndex((m) => m.id === e.after) : -1;
    if (pos < 0) {
      // Anchor gone (deleted, or cut for a reroll): fall back to its old position.
      pos = -1;
      messages.forEach((m, i) => {
        if ((m.index ?? i) <= e.afterIndex) pos = i;
      });
    }
    out.set(pos, [...(out.get(pos) ?? []), e]);
  }
  return out;
}

export interface FoldResult {
  state: LedgerState;
  /** Message id for each ledger turn, index 0 = turn #1. */
  turnMessages: string[];
}

/**
 * Rebuild state from scratch from the active swipe of each message, oldest
 * first. Because nothing else is stored, swiping, editing or deleting a
 * message automatically rolls its changes back.
 */
export function fold(messages: SourceMessage[], maxNotes: number, upToTurn?: number, edits: ManualEdit[] = []): FoldResult {
  const state = emptyState();
  const turnMessages: string[] = [];
  const anchored = anchorEdits(messages, edits);
  const applyEdits = (pos: number) => {
    for (const e of anchored.get(pos) ?? []) applyTurn(state, editOps(e), maxNotes, false);
  };
  applyEdits(-1);
  for (let i = 0; i < messages.length; i++) {
    if (upToTurn !== undefined && state.turn >= upToTurn) break;
    const ops = parseMessage(messages[i]!.text);
    if (ops) {
      applyTurn(state, ops, maxNotes);
      turnMessages.push(messages[i]!.id);
    }
    applyEdits(i);
  }
  return { state, turnMessages };
}

export const SYNTAX_SHEET = [
  "Footer format: write ONLY what changed this reply, inside <ledger> … </ledger> (hidden from the reader), one change per line:",
  "+T <thread> | +R <reminder> | +D <check>   add a note (ids are assigned for you)",
  "~T3 <new text>   rewrite note T3 | -T3   drop note T3 (resolved / satisfied)",
  "H 21:40 | S <key>: <value> | S -<key>   scene values (hour, location, sleep debt, false beliefs)",
  "I +<item> | I -<item>   inventory · P <Handle>=<#hex> Reg<N> <Wit>   new palette entry",
  "B A↔B s+1 g+1   Sparks/Grudge this turn; add ! for a milestone, repair, betray, rom, [family], A(trope) when set or changed",
  "Never reprint the notebook or the 💚 block. Unchanged things are omitted. Nothing changed → no footer.",
].join("\n");

export function renderCurrentInfo(s: LedgerState, includeSyntax: boolean): string {
  const lines: string[] = [];
  lines.push(`[LEDGER · Current Info · after turn #${s.turn} · authoritative state, kept by the extension]`);

  lines.push("📓 GM'S NOTEBOOK");
  const byKind = (k: NoteKind) => s.notes.filter((n) => n.kind === k);
  for (const k of ["R", "T", "D"] as NoteKind[]) {
    const list = byKind(k);
    if (list.length) for (const n of list) lines.push(`${n.id} ${n.text}`);
    else lines.push(`[${k}] ∅`);
  }
  const pal = Object.entries(s.palette);
  if (pal.length) lines.push(`Palette: ${pal.map(([h, v]) => `${h}=${v}`).join(", ")}`);
  const scene = Object.entries(s.scene);
  if (scene.length) lines.push(`Scene: ${scene.map(([k, v]) => `${k}: ${v}`).join(" · ")}`);
  if (s.inventory.length) lines.push(`Inventory: ${s.inventory.join("; ")}`);

  lines.push("💚 BONDS (BOND/Sparks/Grudge · Sparks needed for next BOND · tier)");
  if (!s.bonds.length) lines.push("∅");
  for (const b of s.bonds) {
    const notes: string[] = [`next at ${threshold(b)}`, tierLabel(b.bond, b.rom)];
    if (b.needsRepair) notes.push("climb locked until sincere repair");
    if (b.obsessive) notes.push("obsessive");
    lines.push(`${formatBond(b)} · ${notes.join(" · ")}`);
  }

  if (includeSyntax) lines.push("", SYNTAX_SHEET);
  return lines.join("\n");
}

export type { Note };
