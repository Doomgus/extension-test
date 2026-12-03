import type { SpindleAPI, ChatGetMessageDTO } from "lumiverse-spindle-types";
import { fold, renderCurrentInfo, type SourceMessage } from "./shared/engine";
import { injectCurrentInfo, stripHistory } from "./shared/prompt";
import { DEFAULT_SETTINGS, type LedgerSettings } from "./shared/types";
import type { BackendToFrontend, FrontendToBackend } from "./shared/protocol";

declare const spindle: SpindleAPI;

const SETTINGS_PATH = "settings.json";

function sanitize(raw: Partial<LedgerSettings> | null | undefined): LedgerSettings {
  const s = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  return {
    stripHistory: !!s.stripHistory,
    keepRecentBlocks: Math.max(0, Math.min(20, Math.trunc(Number(s.keepRecentBlocks) || 0))),
    injectCurrentInfo: !!s.injectCurrentInfo,
    injectDepth: Math.max(0, Math.min(50, Math.trunc(Number(s.injectDepth) || 0))),
    includeSyntax: !!s.includeSyntax,
    maxNotes: Math.max(3, Math.min(60, Math.trunc(Number(s.maxNotes) || DEFAULT_SETTINGS.maxNotes))),
    hideInChat: !!s.hideInChat,
  };
}

async function loadSettings(userId?: string): Promise<LedgerSettings> {
  try {
    return sanitize(await spindle.userStorage.getJson<Partial<LedgerSettings>>(SETTINGS_PATH, { fallback: DEFAULT_SETTINGS, userId }));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(patch: Partial<LedgerSettings>, userId?: string): Promise<LedgerSettings> {
  const next = sanitize({ ...(await loadSettings(userId)), ...patch });
  await spindle.userStorage.setJson(SETTINGS_PATH, next, { userId });
  return next;
}

/**
 * Active-swipe text of every message in chat order. When `excludeMessageId`
 * is set (regenerate / swipe), that message and everything after it are left
 * out, so a reroll never sees the changes of the reply it replaces.
 */
async function sourceMessages(chatId: string, excludeMessageId?: string): Promise<SourceMessage[]> {
  const lean = (spindle.host?.capabilities?.["chat-lean-messages-v1"] ?? 0) >= 1;
  const all = (lean
    ? await spindle.chat.getMessages(chatId, { light: true, includeExtra: false })
    : await spindle.chat.getMessages(chatId)) as ChatGetMessageDTO[];
  const sorted = [...all].sort((x, y) => x.index_in_chat - y.index_in_chat);
  const cut = excludeMessageId ? sorted.findIndex((m) => m.id === excludeMessageId) : -1;
  const kept = cut >= 0 ? sorted.slice(0, cut) : sorted;
  return kept.map((m) => ({ id: m.id, text: typeof m.content === "string" ? m.content : "" }));
}

spindle.registerInterceptor(
  async (messages, ctx) => {
    const settings = await loadSettings(ctx.userId);
    if (!settings.stripHistory && !settings.injectCurrentInfo) return messages;

    let out = stripHistory(messages, settings);
    if (!settings.injectCurrentInfo) return out;

    const source = await sourceMessages(ctx.chatId, ctx.excludeMessageId);
    const { state } = fold(source, settings.maxNotes);
    const info = renderCurrentInfo(state, settings.includeSyntax);
    const injected = injectCurrentInfo(out, info, settings.injectDepth);
    return {
      messages: injected.messages,
      breakdown: [{ messageIndex: injected.index, name: "Ledger · Current Info" }],
    };
  },
  { priority: 60 },
);

function reply(payload: BackendToFrontend, userId?: string): void {
  spindle.sendToFrontend(payload, userId);
}

spindle.onFrontendMessage(async (raw, userId) => {
  const msg = raw as FrontendToBackend;
  try {
    if (msg?.type === "ledger:get") {
      const settings = await loadSettings(userId);
      const source = await sourceMessages(msg.chatId);
      const full = fold(source, settings.maxNotes);
      const total = full.state.turn;
      const turn = msg.turn === undefined || msg.turn >= total ? total : Math.max(0, msg.turn);
      const view = turn === total ? full : fold(source, settings.maxNotes, turn);
      reply({
        type: "ledger:state",
        chatId: msg.chatId,
        turn,
        totalTurns: total,
        state: view.state,
        messageId: turn > 0 ? full.turnMessages[turn - 1] ?? null : null,
        currentInfo: renderCurrentInfo(view.state, false),
        settings,
      }, userId);
    } else if (msg?.type === "ledger:settings") {
      const settings = await saveSettings(msg.patch ?? {}, userId);
      reply({ type: "ledger:settings", settings }, userId);
    }
  } catch (err) {
    reply({ type: "ledger:error", message: err instanceof Error ? err.message : String(err) }, userId);
  }
});

function chatIdOf(payload: unknown): string | null {
  const p = payload as { chatId?: string; chat_id?: string; message?: { chat_id?: string } } | null;
  return p?.chatId ?? p?.chat_id ?? p?.message?.chat_id ?? null;
}

for (const event of ["MESSAGE_SENT", "MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED", "CHAT_CHANGED"]) {
  spindle.on(event, (payload, userId) => {
    const chatId = chatIdOf(payload);
    if (chatId) reply({ type: "ledger:changed", chatId }, userId);
  });
}
