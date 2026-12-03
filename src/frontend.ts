import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import type { BackendToFrontend, FrontendToBackend } from "./shared/protocol";
import type { LedgerSettings } from "./shared/types";
import { esc, renderEmpty, renderState, STYLES } from "./frontend/view";
import { startHider } from "./frontend/hide";

type StateMsg = Extract<BackendToFrontend, { type: "ledger:state" }>;

const UI_KEY = "ledger.ui.v1";
const EXPANDED = { width: 360, height: 520 };
const COLLAPSED = { width: 210, height: 40 };

interface UiPrefs {
  collapsed: boolean;
  x?: number;
  y?: number;
}

function loadPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(UI_KEY);
    if (raw) return { collapsed: false, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable: use defaults */
  }
  return { collapsed: false };
}

function savePrefs(p: UiPrefs): void {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function viewport(): { w: number; h: number } {
  return { w: window.innerWidth || 1024, h: window.innerHeight || 768 };
}

/** Expanded size, shrunk to fit narrow phones with a 8px margin. */
function expandedSize(): { width: number; height: number } {
  const { w, h } = viewport();
  return { width: Math.min(EXPANDED.width, w - 16), height: Math.min(EXPANDED.height, h - 96) };
}

function clampPos(x: number, y: number, width: number, height: number): { x: number; y: number } {
  const { w, h } = viewport();
  return {
    x: Math.max(8, Math.min(x, w - width - 8)),
    y: Math.max(8, Math.min(y, h - height - 8)),
  };
}

/** One-line status for the collapsed pill, e.g. "📓 #12 · 🧵 3 · 💚 4". */
export function pillText(msg: StateMsg | null): string {
  if (!msg || msg.totalTurns === 0) return "📓 Ledger";
  const threads = msg.state.notes.filter((n) => n.kind === "T").length;
  return `📓 #${msg.totalTurns} · 🧵 ${threads} · 💚 ${msg.state.bonds.length}`;
}

export function setup(ctx: SpindleFrontendContext) {
  const prefs = loadPrefs();
  const size = prefs.collapsed ? COLLAPSED : expandedSize();
  const { w } = viewport();
  const start = clampPos(prefs.x ?? w - size.width - 16, prefs.y ?? 80, size.width, size.height);

  const widget = ctx.ui.createFloatWidget({
    width: size.width,
    height: size.height,
    initialPosition: start,
    snapToEdge: false,
    tooltip: "Ledger · Notebook & Bonds",
  });

  const root = widget.root;
  const style = document.createElement("style");
  style.textContent = STYLES;
  const shell = document.createElement("div");
  shell.className = "lgr-w";
  root.replaceChildren(style, shell);

  let chatId: string | null = null;
  /** undefined = follow the latest turn. */
  let viewTurn: number | undefined;
  let last: StateMsg | null = null;
  let bodyHtml = renderEmpty("Loading…");
  let disposed = false;

  const send = (msg: FrontendToBackend) => ctx.sendToBackend(msg);
  // Hide right away with the default; the saved setting arrives with the first state.
  const hider = startHider(ctx, true);

  function paint(): void {
    if (prefs.collapsed) {
      shell.innerHTML = `<button type="button" class="lgr-pill" data-act="expand" aria-label="Expand Ledger" aria-expanded="false">${esc(pillText(last))}</button>`;
      return;
    }
    shell.innerHTML = `
      <div class="lgr-w__bar">
        <span class="lgr-w__title">${esc(pillText(last))}</span>
        <button type="button" class="lgr-w__btn" data-act="collapse" aria-label="Collapse Ledger" aria-expanded="true">–</button>
      </div>
      <div class="lgr-w__body">${bodyHtml}</div>`;
  }

  function setCollapsed(collapsed: boolean): void {
    prefs.collapsed = collapsed;
    const next = collapsed ? COLLAPSED : expandedSize();
    widget.setSize(next.width, next.height);
    const pos = widget.getPosition();
    const fixed = clampPos(pos.x, pos.y, next.width, next.height);
    if (fixed.x !== pos.x || fixed.y !== pos.y) widget.moveTo(fixed.x, fixed.y);
    savePrefs({ ...prefs, ...fixed });
    paint();
    shell.querySelector<HTMLButtonElement>("button[data-act]")?.focus();
  }

  function request(): void {
    chatId = ctx.getActiveChat().chatId;
    if (!chatId) {
      last = null;
      bodyHtml = renderEmpty("Open a chat to see its ledger.");
      paint();
      return;
    }
    send({ type: "ledger:get", chatId, turn: viewTurn });
  }

  function show(msg: StateMsg): void {
    hider.setEnabled(msg.settings.hideInChat);
    hider.rescan();
    if (msg.chatId !== chatId) return;
    last = msg;
    bodyHtml = msg.totalTurns === 0
      ? renderEmpty("No tracker blocks in this chat yet. They appear after the first reply with a 📓 Δ footer or a full GM's Notebook / 💚 block.")
      : renderState(msg);
    paint();
  }

  const offBackend = ctx.onBackendMessage((raw) => {
    if (disposed) return;
    const msg = raw as BackendToFrontend;
    if (msg.type === "ledger:state") show(msg);
    else if (msg.type === "ledger:changed" && msg.chatId === chatId) request();
    else if (msg.type === "ledger:settings") {
      hider.setEnabled(msg.settings.hideInChat);
      request();
    }
    else if (msg.type === "ledger:error") {
      bodyHtml = renderEmpty(`Ledger error: ${msg.message}`);
      paint();
    }
  });

  const onClick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "expand") return setCollapsed(false);
    if (act === "collapse") return setCollapsed(true);
    if (!last) return;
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

  shell.addEventListener("click", onClick);
  shell.addEventListener("change", onChange);

  const offs: Array<() => void> = [
    offBackend,
    widget.onDragEnd((pos) => savePrefs({ ...prefs, x: pos.x, y: pos.y })),
  ];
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

  paint();
  request();

  return () => {
    disposed = true;
    for (const off of offs) off();
    hider.stop();
    shell.removeEventListener("click", onClick);
    shell.removeEventListener("change", onChange);
    widget.destroy();
  };
}
