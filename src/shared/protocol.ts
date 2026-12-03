import type { LedgerSettings, LedgerState } from "./types";

export type FrontendToBackend =
  | { type: "ledger:get"; chatId: string; turn?: number }
  | { type: "ledger:settings"; patch: Partial<LedgerSettings> };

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
    }
  | { type: "ledger:settings"; settings: LedgerSettings }
  | { type: "ledger:changed"; chatId: string }
  | { type: "ledger:error"; message: string };
