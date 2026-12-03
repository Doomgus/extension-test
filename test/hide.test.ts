import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { startHider } from "../src/frontend/hide";
import { fold } from "../src/shared/engine";
import { stripBlocks } from "../src/shared/parse";

function host() {
  const win = new Window();
  (globalThis as any).document = win.document;
  (globalThis as any).MutationObserver = win.MutationObserver;
  (globalThis as any).Element = win.Element;
  win.document.body.innerHTML = `
    <div class="bubble" data-mid="m1">
      <p>Prose.</p>
      <details><summary>📓 GM'S NOTEBOOK · #4</summary>- [T] x</details>
      <details><summary>💚</summary>Elen↔JohDav +1/0/0</details>
      <details><summary>Spoiler</summary>keep me</details>
    </div>
    <details class="outside"><summary>📓 GM'S NOTEBOOK · #1</summary>not a message</details>`;
  const tags: any[] = [];
  let styles = 0;
  const ctx: any = {
    dom: {
      addStyle: () => { styles++; return () => { styles--; }; },
      getMessageId: (el: Element) => el.closest("[data-mid]")?.getAttribute("data-mid") ?? null,
    },
    messages: {
      registerTagInterceptor: (o: any) => { tags.push(o); return () => tags.splice(tags.indexOf(o), 1); },
    },
  };
  return { win, ctx, tags, styles: () => styles };
}

const hidden = (win: Window) => [...win.document.querySelectorAll("[data-lgr-hidden] > summary")].map((s) => s.textContent);

describe("hiding tracker blocks in chat", () => {
  test("hides old tracker <details> inside messages only, keeps spoilers", () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    expect(hidden(h.win)).toEqual(["📓 GM'S NOTEBOOK · #4", "💚"]);
    expect(h.tags).toEqual([{ tagName: "ledger", removeFromMessage: true }]);
    hider.stop();
  });

  test("blocks rendered later are hidden too", async () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    const bubble = h.win.document.createElement("div");
    bubble.setAttribute("data-mid", "m2");
    bubble.innerHTML = `<details><summary>📓 Δ</summary>+T new</details>`;
    h.win.document.body.appendChild(bubble);
    await new Promise((r) => setTimeout(r, 60));
    expect(hidden(h.win)).toContain("📓 Δ");
    hider.stop();
  });

  test("turning it off shows everything again; stop cleans up", () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    hider.setEnabled(false);
    expect(hidden(h.win)).toEqual([]);
    expect(h.tags).toHaveLength(0);
    hider.setEnabled(true);
    expect(hidden(h.win)).toHaveLength(2);
    hider.stop();
    expect(hidden(h.win)).toEqual([]);
    expect(h.styles()).toBe(0);
    expect(h.tags).toHaveLength(0);
  });
});

describe("<ledger> footer", () => {
  const msg = "Prose.\n\n<ledger>\n+T Find the ledger\nB Elen↔JohDav s+2\n</ledger>\n\n<cyoa>1.</cyoa>";

  test("is parsed as a delta", () => {
    const { state } = fold([{ id: "a", text: msg }], 15);
    expect(state.notes[0]).toMatchObject({ id: "T1", text: "Find the ledger" });
    expect(state.bonds[0]).toMatchObject({ sparks: 2 });
  });

  test("is stripped from the prompt", () => {
    const out = stripBlocks(msg);
    expect(out).not.toContain("<ledger>");
    expect(out).toContain("<cyoa>");
  });
});
