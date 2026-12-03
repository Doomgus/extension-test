import { beforeAll, describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import type { LlmMessageDTO } from "lumiverse-spindle-types";

/**
 * Minimal mock Lumiverse host: a backend `spindle` global with an in-memory
 * chat, storage and event bus, plus a frontend ctx with a drawer tab.
 */
type Handler = (payload: unknown, userId?: string) => unknown;

const chat: Array<{ id: string; index_in_chat: number; content: string }> = [];
const storage = new Map<string, unknown>();
const events = new Map<string, Handler[]>();
const toFrontend: unknown[] = [];
let interceptor: ((m: LlmMessageDTO[], ctx: any) => Promise<any>) | null = null;
let frontendHandler: Handler | null = null;

const delta = (...lines: string[]) => `Prose.\n<details><summary>📓 Δ</summary>\n${lines.join("<br>\n")}\n</details>`;

(globalThis as any).spindle = {
  host: { capabilities: { "uuid-v1": 1 } },
  uuid: { v4: async () => "00000000-0000-4000-8000-000000000000", v7: async () => `0190a000-0000-7000-8000-${String(Date.now()).padStart(12, "0")}` },
  registerInterceptor: (h: any) => { interceptor = h; return () => {}; },
  onFrontendMessage: (h: Handler) => { frontendHandler = h; return () => {}; },
  sendToFrontend: (p: unknown) => toFrontend.push(p),
  on: (e: string, h: Handler) => { events.set(e, [...(events.get(e) ?? []), h]); return () => {}; },
  chat: { getMessages: async () => chat.map((m) => ({ ...m, is_user: false })) },
  userStorage: {
    getJson: async (p: string, o: any) => (storage.has(p) ? storage.get(p) : o?.fallback),
    setJson: async (p: string, v: unknown) => void storage.set(p, v),
  },
};

beforeAll(async () => {
  await import("../src/backend");
});

function setChat(...contents: string[]) {
  chat.length = 0;
  contents.forEach((content, i) => chat.push({ id: `m${i}`, index_in_chat: i, content }));
}

const history = (): LlmMessageDTO[] => [
  { role: "system", content: "preset <details><summary>Spoiler</summary>keep</details>" },
  ...chat.map((m, i) => ({ role: (i % 2 ? "assistant" : "user") as "assistant" | "user", content: m.content, __isChatHistory: true, sourceMessageId: m.id })),
];

const ctx = (extra: object = {}) => ({ userId: "u", chatId: "c", generationType: "normal", isDryRun: false, ...extra });

describe("backend interceptor", () => {
  test("strips old blocks and injects one Current Info block", async () => {
    setChat("hi", delta("+T Find the ledger"), "go", delta("~T1 Ledger found", "B Elen↔JohDav s+2"), "and?");
    const res = await interceptor!(history(), ctx());
    const hist = res.messages.filter((m: LlmMessageDTO) => m.__isChatHistory).map((m: LlmMessageDTO) => m.content as string);
    expect(hist.filter((t: string) => t.includes("📓 Δ</summary>"))).toHaveLength(0);
    expect(hist).toHaveLength(5);
    expect(res.messages[0].content).toContain("keep");
    const info = res.messages[res.breakdown[0].messageIndex];
    expect(info.role).toBe("system");
    expect(info.content).toContain("T1 Ledger found");
    expect(info.content).toContain("Elen↔JohDav 0/2/0");
    // depth 1: just before the latest chat turn
    expect(res.breakdown[0].messageIndex).toBe(res.messages.length - 2);
  });

  test("regenerate/swipe excludes the reply being replaced", async () => {
    setChat("hi", delta("+T one"), "go", delta("+T two"));
    const res = await interceptor!(history(), ctx({ generationType: "swipe", excludeMessageId: "m3" }));
    const info = res.messages[res.breakdown[0].messageIndex].content as string;
    expect(info).toContain("T1 one");
    expect(info).not.toContain("T2 two");
  });

  test("settings: keep recent blocks and disable injection", async () => {
    setChat("hi", delta("+T one"), "go", delta("+T two"));
    await frontendHandler!({ type: "ledger:settings", patch: { keepRecentBlocks: 1, injectCurrentInfo: false } }, "u");
    const res = await interceptor!(history(), ctx());
    expect(Array.isArray(res)).toBe(true);
    const texts = (res as LlmMessageDTO[]).map((m) => m.content as string);
    expect(texts.filter((t) => t.includes("📓 Δ"))).toHaveLength(1);
    expect(texts.at(-1)).toContain("+T two");
    await frontendHandler!({ type: "ledger:settings", patch: { keepRecentBlocks: 0, injectCurrentInfo: true } }, "u");
  });

  test("panel request returns state, earlier turns and settings", async () => {
    setChat("hi", delta("+T one"), "go", delta("+T two"));
    toFrontend.length = 0;
    await frontendHandler!({ type: "ledger:get", chatId: "c", turn: 1 }, "u");
    const msg = toFrontend[0] as any;
    expect(msg).toMatchObject({ type: "ledger:state", turn: 1, totalTurns: 2, messageId: "m1" });
    expect(msg.state.notes).toHaveLength(1);
  });

  test("manual edits apply, persist and undo", async () => {
    setChat("hi", delta("+T one", "B Elen↔JohDav s+1"));
    toFrontend.length = 0;
    await frontendHandler!({ type: "ledger:edit", chatId: "c", lines: ["B Elen↔JohDav =7/2/0 rom", "+R by hand"] }, "u");
    let st = toFrontend.at(-1) as any;
    expect(st.state.bonds[0]).toMatchObject({ bond: 7, sparks: 2, rom: true });
    expect(st.edits).toHaveLength(1);
    const res = await interceptor!(history(), ctx());
    expect(res.messages[res.breakdown[0].messageIndex].content).toContain("R1 by hand");
    await frontendHandler!({ type: "ledger:edit", chatId: "c", lines: ["nonsense"] }, "u");
    expect((toFrontend.at(-1) as any).type).toBe("ledger:error");
    await frontendHandler!({ type: "ledger:undo", chatId: "c", id: st.edits[0].id }, "u");
    st = toFrontend.at(-1) as any;
    expect(st.edits).toHaveLength(0);
    expect(st.state.bonds[0].bond).toBe(0);
  });

  test("message events notify the panel", () => {
    toFrontend.length = 0;
    for (const h of events.get("MESSAGE_SWIPED") ?? []) h({ chatId: "c", message: {} }, "u");
    expect(toFrontend).toEqual([{ type: "ledger:changed", chatId: "c" }]);
  });
});

describe("frontend lifecycle", () => {
  test("mounts a floating window, renders, collapses, and tears down cleanly", async () => {
    const win = new Window({ width: 1280, height: 800 });
    (globalThis as any).document = win.document;
    (globalThis as any).window = win;
    (globalThis as any).localStorage = win.localStorage;
    (globalThis as any).MutationObserver = win.MutationObserver;
    (globalThis as any).Element = win.Element;
    (globalThis as any).HTMLElement = win.HTMLElement;
    (globalThis as any).ShadowRoot = win.ShadowRoot;
    const { setup } = await import("../src/frontend");
    const tagRegs: any[] = [];


    const sent: any[] = [];
    let backendCb: Handler | null = null;
    let destroyed = false;
    const offs = { events: 0, backend: 0, drag: 0 };
    const root = win.document.createElement("div") as unknown as HTMLElement;
    let created: any = null;
    let size = { w: 0, h: 0 };
    let pos = { x: 0, y: 0 };
    const fctx: any = {
      ui: {
        createFloatWidget: (o: any) => {
          created = o;
          size = { w: o.width, h: o.height };
          pos = o.initialPosition;
          return {
            root,
            setSize: (w: number, h: number) => { size = { w, h }; },
            getPosition: () => pos,
            moveTo: (x: number, y: number) => { pos = { x, y }; },
            onDragEnd: () => () => { offs.drag++; },
            destroy: () => { destroyed = true; },
          };
        },
      },
      dom: {

        getMessageId: () => null,
      },
      messages: {
        registerTagInterceptor: (o: any) => { tagRegs.push(o); return () => { tagRegs.splice(tagRegs.indexOf(o), 1); }; },
      },
      getActiveChat: () => ({ chatId: "c", characterId: null }),
      sendToBackend: (p: unknown) => sent.push(p),
      onBackendMessage: (h: Handler) => { backendCb = h; return () => { offs.backend++; }; },
      events: { on: () => () => { offs.events++; } },
    };

    const teardown = setup(fctx) as () => void;
    expect(sent[0]).toEqual({ type: "ledger:get", chatId: "c", turn: undefined });
    expect(tagRegs).toEqual([{ tagName: "ledger", removeFromMessage: true }]);

    setChat("hi", delta("+T one", "B Elen↔JohDav s+1"));
    toFrontend.length = 0;
    await frontendHandler!(sent[0], "u");
    backendCb!(toFrontend[0]);
    // opens on the Bonds tab
    expect(root.querySelector('[role="tab"][aria-selected="true"]')!.getAttribute("data-tab")).toBe("bonds");
    expect(root.querySelector(".lgr-bond")!.textContent).toContain("JohDav");
    expect(root.querySelector(".lgr-panel")!.textContent).not.toContain("one");

    // the filter hides non-matching cards
    const filter = root.querySelector("input[data-filter]") as any;
    filter.value = "nobody";
    filter.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect((root.querySelector(".lgr-bond") as any).hidden).toBe(true);
    expect((root.querySelector(".lgr-nomatch") as any).hidden).toBe(false);
    filter.value = "joh";
    filter.dispatchEvent(new win.Event("input", { bubbles: true }));
    expect((root.querySelector(".lgr-bond") as any).hidden).toBe(false);

    // switch to Notes; the choice is remembered
    (root.querySelector('[data-tab="notes"]') as any).click();
    expect(root.querySelector(".lgr-panel")!.textContent).toContain("T1");
    expect(root.querySelector(".lgr-panel")!.textContent).toContain("one");
    expect(JSON.parse(win.localStorage.getItem("ledger.ui.v1")!).tab).toBe("notes");

    // a state for a different chat is ignored
    backendCb!({ ...(toFrontend[0] as object), chatId: "other", state: { ...(toFrontend[0] as any).state, notes: [] } });
    expect(root.textContent).toContain("one");

    // starts expanded, on screen, near the top right
    expect(created.width).toBe(380);
    expect(root.style.height).toBe("100%");
    expect(created.initialPosition.x).toBeGreaterThan(800);
    expect(root.querySelector(".lgr-w__title")!.textContent).toBe("LEDGER #1 · 1 BONDS · 1 THREADS");

    // collapse to the pill and back; state is remembered
    (root.querySelector('[data-act="collapse"]') as any).click();
    expect(size).toEqual({ w: 210, h: 40 });
    expect(root.querySelector(".lgr-pill")!.textContent).toBe("LEDGER #1 · 1 BONDS · 1 THREADS");
    expect(JSON.parse(win.localStorage.getItem("ledger.ui.v1")!).collapsed).toBe(true);
    (root.querySelector('[data-act="expand"]') as any).click();
    expect(size.w).toBe(380);
    expect(root.textContent).toContain("one");

    // turning the setting off unregisters the tag interceptor
    backendCb!({ type: "ledger:settings", settings: { ...(toFrontend[0] as any).settings, hideInChat: false } });
    expect(tagRegs).toHaveLength(0);

    teardown();

    expect(destroyed).toBe(true);
    expect(offs.drag).toBe(1);
    expect(offs.backend).toBe(1);
    expect(offs.events).toBe(5);
    backendCb!({ type: "ledger:error", message: "late" });
    expect(root.querySelector(".lgr-w")!.textContent).not.toContain("late");
  });
});
