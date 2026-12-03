import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import { classifySummary } from "../shared/parse";

/**
 * Hides tracker blocks in the chat display only. Saved message text is never
 * changed: Ledger rebuilds its state from it.
 *
 *  - <ledger>…</ledger> footers: a host tag interceptor removes them while the
 *    message renders, including mid-stream, so they never flash on screen.
 *  - Older <details> blocks (📓 Δ, 📓 GM'S NOTEBOOK, 💚) inside message
 *    bubbles get an inline display:none. Ordinary spoilers are left alone.
 *
 * Lumiverse renders message HTML that carries a <style> tag inside an open
 * shadow root ("HTML island"). Page-level queries and stylesheets can't see
 * into it, so the hider walks into those shadow roots, observes them, and
 * hides with an inline style instead of a page stylesheet.
 */

const ATTR = "data-lgr-hidden";
const OBSERVE: MutationObserverInit = { childList: true, subtree: true, characterData: true };

export interface Hider {
  setEnabled(enabled: boolean): void;
  /** Re-scan everything currently rendered. */
  rescan(): void;
  stop(): void;
}

export function startHider(ctx: SpindleFrontendContext, initiallyEnabled: boolean): Hider {
  let enabled = initiallyEnabled;
  let offTag: (() => void) | null = null;
  const hiddenEls = new Set<HTMLElement>();
  const observedRoots = new WeakSet<Node>();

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

  /** True when the element sits in a message bubble, crossing shadow-root boundaries. */
  function inMessage(el: Element): boolean {
    let node: Element | null = el;
    while (node) {
      try {
        if (ctx.dom.getMessageId(node) !== null) return true;
      } catch {
        return false;
      }
      const root = node.getRootNode();
      node = root instanceof ShadowRoot ? root.host : null;
    }
    return false;
  }

  function hide(el: HTMLElement): void {
    el.setAttribute(ATTR, "");
    el.style.setProperty("display", "none", "important");
    hiddenEls.add(el);
  }

  function unhide(el: HTMLElement): void {
    el.removeAttribute(ATTR);
    el.style.removeProperty("display");
    hiddenEls.delete(el);
  }

  function apply(el: Element): void {
    if (!(el instanceof HTMLElement) || !isTracker(el) || !inMessage(el)) return;
    if (enabled) hide(el);
    else if (el.hasAttribute(ATTR)) unhide(el);
  }

  function scan(root: ParentNode): void {
    if (root instanceof Element && root.matches("details")) apply(root);
    root.querySelectorAll("details").forEach(apply);
    const hosts = root.querySelectorAll("*");
    const self = root instanceof Element && root.shadowRoot ? [root] : [];
    for (const host of [...self, ...hosts]) {
      const shadow = host.shadowRoot;
      if (!shadow || !inMessage(host)) continue;
      if (!observedRoots.has(shadow)) {
        observedRoots.add(shadow);
        observer.observe(shadow, OBSERVE);
      }
      scan(shadow);
    }
  }

  const pending = new Set<ParentNode>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  function flush(): void {
    timer = null;
    for (const node of pending) if ((node as Node).isConnected) scan(node);
    pending.clear();
  }

  const observer = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) if (n.nodeType === 1) pending.add(n as Element);
      // summary text arriving while a block streams in
      const target = r.target.nodeType === 1 ? (r.target as Element) : r.target.parentElement;
      const host = target?.closest("details");
      if (host) pending.add(host);
    }
    if (pending.size && !timer) timer = setTimeout(flush, 30);
  });
  observer.observe(document.body, OBSERVE);

  registerTag();
  scan(document);

  return {
    setEnabled(next: boolean) {
      if (next === enabled) return;
      enabled = next;
      registerTag();
      if (!enabled) for (const el of [...hiddenEls]) unhide(el);
      scan(document);
    },
    rescan() {
      scan(document);
    },
    stop() {
      observer.disconnect();
      if (timer) clearTimeout(timer);
      offTag?.();
      for (const el of [...hiddenEls]) unhide(el);
    },
  };
}
