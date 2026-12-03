/** Note categories from the GM's Notebook: Reminder, Thread, Debug. */
export type NoteKind = "R" | "T" | "D";

export interface Note {
  /** Stable id shown to the model, e.g. "T3". Never reused within a chat. */
  id: string;
  kind: NoteKind;
  text: string;
  /** Ledger turn (#N) that created the note; used for oldest-first pruning. */
  bornTurn: number;
  /** Ledger turn that last touched the note. */
  touchedTurn: number;
}

export interface Bond {
  /** Canonical pair key: "A↔B" using handles only (no tropes). */
  key: string;
  a: string;
  b: string;
  tropesA: string[];
  tropesB: string[];
  bond: number;
  sparks: number;
  grudge: number;
  rom: boolean;
  families: string[];
  /** Set by a drop of 2+ in one turn; blocks climbing until a repair beat. */
  needsRepair: boolean;
  /** foe family: the Grudge → Sparks +2 conversion has been used. */
  foeRepairUsed: boolean;
  /** yan: Grudge reached 5 and BOND held; relationship turned obsessive. */
  obsessive: boolean;
}

export interface LedgerState {
  /** Number of ledger turns applied so far (the notebook's #N). */
  turn: number;
  notes: Note[];
  /** Next numeric id per kind. */
  counters: Record<NoteKind, number>;
  /** Speaker palette registry: handle → "hex RegN Wit". Never pruned. */
  palette: Record<string, string>;
  /** Free-form scene/stat values (hour, location, sleep debt, false beliefs…). */
  scene: Record<string, string>;
  inventory: string[];
  bonds: Bond[];
  /** Anomalies found while applying deltas, shown in the panel only. */
  warnings: string[];
}

/** One parsed instruction from a delta or snapshot block. */
export type Op =
  | { op: "note.add"; kind: NoteKind; text: string }
  | { op: "note.edit"; id: string; text: string }
  | { op: "note.drop"; id: string }
  | { op: "notes.replace"; notes: Array<{ kind: NoteKind; text: string }> }
  | { op: "palette.set"; handle: string; value: string }
  | { op: "scene.set"; key: string; value: string }
  | { op: "scene.drop"; key: string }
  | { op: "inv.add"; item: string }
  | { op: "inv.drop"; item: string }
  | { op: "bond"; change: BondChange }
  | { op: "bond.drop"; a: string; b: string }
  | { op: "bonds.replace"; changes: BondChange[] };

export interface BondChange {
  a: string;
  b: string;
  /** Present only when the line wrote "(…)" after the handle. */
  tropesA?: string[];
  tropesB?: string[];
  sparks?: number;
  grudge?: number;
  bond?: number;
  /** Absolute BOND/Sparks/Grudge, from "=6/3/0" or a legacy 💚 snapshot. */
  absolute?: [number, number, number];
  milestone?: boolean;
  repair?: boolean;
  betray?: boolean;
  rom?: boolean;
  families?: string[];
}

/** A tracker block found in one message. */
export interface FoundBlock {
  type: "delta" | "notebook" | "bonds";
  start: number;
  end: number;
  body: string;
}

export interface LedgerSettings {
  /** Remove tracker blocks from chat history before it reaches the model. */
  stripHistory: boolean;
  /** Keep blocks in this many most-recent assistant messages (0 = strip all). */
  keepRecentBlocks: number;
  /** Inject the compiled Current Info block. */
  injectCurrentInfo: boolean;
  /** Insert Current Info this many chat-history messages from the end. */
  injectDepth: number;
  /** Append the short delta-syntax cheat sheet to Current Info. */
  includeSyntax: boolean;
  /** Notebook cap; the oldest least relevant note is pruned past it. */
  maxNotes: number;
  /** Hide tracker blocks in the chat display (saved text is unchanged). */
  hideInChat: boolean;
}

export const DEFAULT_SETTINGS: LedgerSettings = {
  stripHistory: true,
  keepRecentBlocks: 0,
  injectCurrentInfo: true,
  injectDepth: 1,
  includeSyntax: true,
  maxNotes: 15,
  hideInChat: true,
};

/**
 * A change made by hand in the Ledger window. Stored per chat beside the
 * messages and applied right after the message it was made after, so swipes
 * and rerolls of later replies keep it.
 */
export interface ManualEdit {
  id: string;
  /** Message id the edit follows; null when the chat was empty. */
  after: string | null;
  /** index_in_chat of that message, used if the message is gone. */
  afterIndex: number;
  /** Delta lines, same syntax as a <ledger> footer. */
  lines: string[];
  /** Epoch ms. */
  at: number;
}
