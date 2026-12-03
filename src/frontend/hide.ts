import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import { classifySummary } from "../shared/parse";

/**
 * Hides tracker blocks in the chat display only. Saved message text is never
 * changed: Ledger rebuilds its state from it.
 *
 *  - <ledger>…</ledger> footers: a host tag interceptor removes them while the
 *    message renders, including mid-stream, so they never flash on screen.
 *  - Older <details> blocks (📓 Δ, 📓 GM'S NOTEBOOK, 💚): marked with a data
 *    attribute inside message bubbles and hidden by a host-managed style.
 *    Ordinary <details> spoilers are left alone.
 */

const ATTR = "data-lgr-hidden";

export interface Hider {
  setEnabled(enabled: boolean): void;
  /** Re-scan everything currently rendered. */
  rescan(): void;
  stop(): void;
}

export function startHider(ctx: SpindleFrontendContext, initiallyEnabled: boolean): Hider {
  let enabled = initiallyEnabled;
  let offTag: (() => void) | null = null;
  const removeStyle = ctx.dom.addStyle(`details[${ATTR}]{display:none}`);

  function registerTag(): void {
    offTag?.();
    offTag = enabled
      ? ctx.messages.registerTagInterceptor({ tagName: "ledger", removeFromMessage: true }, () => {})
      : null;
  }

  function isTracker(el: Element): boolean {
    const summary = el.querySelector(":scope > summary");
    return !!summary && classifySummary(summary.innerHTML) !== null;
  }

  function inMessage(el: Element): boolean {
    try {
      return ctx.dom.getMessageId(el) !== null;
    } catch {
      return false;
    }
  }

  function apply(el: Element): void {
    if (!inMessage(el) || !isTracker(el)) return;
    if (enabled) el.setAttribute(ATTR, "");
    else el.removeAttribute(ATTR);
  }

  function scan(root: ParentNode): void {
    if (root instanceof Element && root.matches("details")) apply(root);
    root.querySelectorAll?.("details").forEach(apply);
  }

  const pending = new Set<ParentNode>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  function flush(): void {
    timer = null;
    for (const node of pending) scan(node);
    pending.clear();
  }

  const observer = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) if (n.nodeType === 1) pending.add(n as Element);
      // summary text arriving while a block streams in
      if (r.type === "characterData" || r.target.nodeType === 1) {
        const host = (r.target.nodeType === 1 ? r.target as Element : r.target.parentElement)?.closest("details");
        if (host) pending.add(host);
      }
    }
    if (pending.size && !timer) timer = setTimeout(flush, 30);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });

  registerTag();
  scan(document);

  return {
    setEnabled(next: boolean) {
      if (next === enabled) return;
      enabled = next;
      registerTag();
      scan(document);
    },
    rescan() {
      scan(document);
    },
    stop() {
      observer.disconnect();
      if (timer) clearTimeout(timer);
      offTag?.();
      document.querySelectorAll(`[${ATTR}]`).forEach((el) => el.removeAttribute(ATTR));
      removeStyle();
    },
  };
}
