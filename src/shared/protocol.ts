import type { LedgerSettings, LedgerState, ManualEdit } from "./types";

export type FrontendToBackend =
  | { type: "ledger:get"; chatId: string; turn?: number }
  | { type: "ledger:settings"; patch: Partial<LedgerSettings> }
  /** Apply delta lines by hand, after the chat's latest message. */
  | { type: "ledger:edit"; chatId: string; lines: string[] }
  | { type: "ledger:undo"; chatId: string; id: string };

export type BackendToFrontend =
  | {
      type: "ledger:state";
      chatId: string;
      turn: number;
      totalTurns: number;
      state: LedgerState;
      messageId: string | null;
      currentInfo: string;
      settings: LedgerSettings;
      /** Manual edits for this chat, oldest first. */
      edits: ManualEdit[];
    }
  | { type: "ledger:settings"; settings: LedgerSettings }
  | { type: "ledger:changed"; chatId: string }
  | { type: "ledger:error"; message: string };
