import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import type { BackendToFrontend, FrontendToBackend } from "./shared/protocol";
import type { LedgerSettings } from "./shared/types";
import { renderEmpty, renderState, STYLES } from "./frontend/view";

const TAB_ID = "ledger";
const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M12 9.5c-.8-1.2-3-1-3 .8 0 1.4 3 3.2 3 3.2s3-1.8 3-3.2c0-1.8-2.2-2-3-.8z"/></svg>`;

type StateMsg = Extract<BackendToFrontend, { type: "ledger:state" }>;

export function setup(ctx: SpindleFrontendContext) {
  const tab = ctx.ui.registerDrawerTab({
    id: TAB_ID,
    title: "Ledger · Notebook & Bonds",
    shortName: "Ledger",
    headerTitle: "Ledger",
    description: "Current GM's Notebook and Bonds state for this chat",
    keywords: ["notebook", "bonds", "tracker", "ledger"],
    iconSvg: ICON,
  });

  const root = tab.root;
  const style = document.createElement("style");
  style.textContent = STYLES;
  const body = document.createElement("div");
  root.replaceChildren(style, body);

  let chatId: string | null = null;
  /** undefined = follow the latest turn. */
  let viewTurn: number | undefined;
  let last: StateMsg | null = null;
  let disposed = false;

  const send = (msg: FrontendToBackend) => ctx.sendToBackend(msg);

  function request(): void {
    chatId = ctx.getActiveChat().chatId;
    if (!chatId) {
      last = null;
      body.innerHTML = renderEmpty("Open a chat to see its ledger.");
      tab.setBadge(null);
      return;
    }
    send({ type: "ledger:get", chatId, turn: viewTurn });
  }

  function show(msg: StateMsg): void {
    if (msg.chatId !== chatId) return;
    last = msg;
    if (msg.totalTurns === 0) {
      body.innerHTML = renderEmpty("No tracker blocks in this chat yet. They appear after the first reply that writes a 📓 Δ footer.");
    } else {
      body.innerHTML = renderState(msg);
    }
    tab.setBadge(msg.totalTurns ? `#${msg.totalTurns}` : null);
  }

  const offBackend = ctx.onBackendMessage((raw) => {
    if (disposed) return;
    const msg = raw as BackendToFrontend;
    if (msg.type === "ledger:state") show(msg);
    else if (msg.type === "ledger:changed" && msg.chatId === chatId) request();
    else if (msg.type === "ledger:settings") request();
    else if (msg.type === "ledger:error") body.innerHTML = renderEmpty(`Ledger error: ${msg.message}`);
  });

  const onClick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
    if (!btn || !last) return;
    const act = btn.dataset.act;
    if (act === "prev") viewTurn = Math.max(1, last.turn - 1);
    else if (act === "next") viewTurn = last.turn + 1 >= last.totalTurns ? undefined : last.turn + 1;
    else if (act === "latest") viewTurn = undefined;
    else if (act === "copy") {
      void navigator.clipboard?.writeText(last.currentInfo).catch(() => {});
      return;
    }
    request();
  };

  const onChange = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.setting as keyof LedgerSettings | undefined;
    if (!key) return;
    const value = input.type === "checkbox" ? input.checked : Number(input.value);
    send({ type: "ledger:settings", patch: { [key]: value } as Partial<LedgerSettings> });
  };

  body.addEventListener("click", onClick);
  body.addEventListener("change", onChange);

  const offs: Array<() => void> = [offBackend, tab.onActivate(request)];
  for (const event of ["CHAT_SWITCHED", "GENERATION_ENDED", "MESSAGE_SWIPED", "MESSAGE_DELETED", "MESSAGE_EDITED"]) {
    try {
      offs.push(ctx.events.on(event, () => {
        if (event === "CHAT_SWITCHED") viewTurn = undefined;
        request();
      }));
    } catch {
      /* event not offered by this host; backend push still refreshes */
    }
  }

  request();

  return () => {
    disposed = true;
    for (const off of offs) off();
    body.removeEventListener("click", onClick);
    body.removeEventListener("change", onChange);
    tab.destroy();
  };
}
