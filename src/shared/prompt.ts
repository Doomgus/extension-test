import type { LlmMessageDTO } from "lumiverse-spindle-types";
import { findBlocks, stripBlocks } from "./parse";
import type { LedgerSettings } from "./types";

function textOf(content: LlmMessageDTO["content"]): string {
  if (typeof content === "string") return content;
  return content.map((p) => ("text" in p && typeof p.text === "string" ? p.text : "")).join("");
}

function stripContent(content: LlmMessageDTO["content"]): LlmMessageDTO["content"] {
  if (typeof content === "string") return stripBlocks(content);
  return content.map((p) => ("text" in p && typeof p.text === "string" ? { ...p, text: stripBlocks(p.text) } : p));
}

/**
 * Remove tracker blocks from chat-history turns, optionally keeping the most
 * recent `keepRecentBlocks` messages that carry one. Non-history messages
 * (preset blocks, world info) are left alone.
 */
export function stripHistory(messages: LlmMessageDTO[], settings: LedgerSettings): LlmMessageDTO[] {
  if (!settings.stripHistory) return messages;
  let keep = Math.max(0, settings.keepRecentBlocks);
  const out = [...messages];
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i]!;
    if (!m.__isChatHistory) continue;
    if (!findBlocks(textOf(m.content)).length) continue;
    if (keep > 0) {
      keep--;
      continue;
    }
    out[i] = { ...m, content: stripContent(m.content) };
  }
  return out;
}

/**
 * Insert the Current Info system message `depth` chat-history turns from the
 * end (depth 0 = after the last history turn). Returns the new array and the
 * index the block landed at.
 */
export function injectCurrentInfo(messages: LlmMessageDTO[], info: string, depth: number): { messages: LlmMessageDTO[]; index: number } {
  const history: number[] = [];
  messages.forEach((m, i) => m.__isChatHistory && history.push(i));
  let index: number;
  if (!history.length) index = Math.max(0, messages.length - 1);
  else {
    const d = Math.max(0, Math.min(depth, history.length));
    index = d === 0 ? history[history.length - 1]! + 1 : history[history.length - d]!;
  }
  const out = [...messages];
  out.splice(index, 0, { role: "system", content: info });
  return { messages: out, index };
}
