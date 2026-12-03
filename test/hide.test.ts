import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { startHider } from "../src/frontend/hide";
import { fold } from "../src/shared/engine";
import { stripBlocks } from "../src/shared/parse";

function host() {
  const win = new Window();
  const g = globalThis as any;
  g.document = win.document;
  g.MutationObserver = win.MutationObserver;
  g.Element = win.Element;
  g.HTMLElement = win.HTMLElement;
  g.ShadowRoot = win.ShadowRoot;
  win.document.body.innerHTML = `
    <div class="bubble" data-message-id="m1">
      <p>Prose.</p>
      <details><summary>📓 GM'S NOTEBOOK · #4</summary>- [T] x</details>
      <details><summary>Spoiler</summary>keep me</details>
      <div class="island"></div>
    </div>
    <details class="outside"><summary>📓 GM'S NOTEBOOK · #1</summary>not a message</details>`;
  // Lumiverse renders message HTML containing <style> inside an open shadow root.
  const island = win.document.querySelector(".island")!.attachShadow({ mode: "open" });
  island.innerHTML = `<style>.x{}</style><details><summary>NPC THOUGHTS</summary>t</details><details><summary>💚</summary>Elen↔JohDav +1/0/0</details>`;

  const tags: any[] = [];
  const ctx: any = {
    dom: { getMessageId: (el: Element) => el.closest("[data-message-id]")?.getAttribute("data-message-id") ?? null },
    messages: {
      registerTagInterceptor: (o: any) => { tags.push(o); return () => tags.splice(tags.indexOf(o), 1); },
    },
  };
  return { win, ctx, tags, island };
}

function hiddenSummaries(win: Window, island: ShadowRoot): string[] {
  const all: any[] = [...win.document.querySelectorAll("details"), ...island.querySelectorAll("details")];
  return all.filter((d) => (d as any).style.display === "none").map((d) => d.querySelector("summary")!.textContent!);
}

describe("hiding tracker blocks in chat", () => {
  test("hides tracker <details> in messages, including inside HTML islands; keeps spoilers", () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    expect(hiddenSummaries(h.win, h.island as any)).toEqual(["📓 GM'S NOTEBOOK · #4", "💚"]);
    expect(h.tags).toEqual([{ tagName: "ledger", removeFromMessage: true }]);
    hider.stop();
  });

  test("blocks rendered later are hidden too, in the page and in islands", async () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    const bubble = h.win.document.createElement("div");
    bubble.setAttribute("data-message-id", "m2");
    bubble.innerHTML = `<details><summary>📓 Δ</summary>+T new</details>`;
    h.win.document.body.appendChild(bubble);
    const later = h.win.document.createElement("details");
    later.innerHTML = `<summary>💚</summary>A↔B +2/0/0`;
    h.island.appendChild(later);
    await new Promise((r) => setTimeout(r, 80));
    const hidden = hiddenSummaries(h.win, h.island as any);
    expect(hidden).toContain("📓 Δ");
    expect(hidden.filter((s) => s === "💚")).toHaveLength(2);
    hider.stop();
  });

  test("turning it off shows everything again; stop cleans up", () => {
    const h = host();
    const hider = startHider(h.ctx, true);
    hider.setEnabled(false);
    expect(hiddenSummaries(h.win, h.island as any)).toEqual([]);
    expect(h.tags).toHaveLength(0);
    hider.setEnabled(true);
    expect(hiddenSummaries(h.win, h.island as any)).toHaveLength(2);
    hider.stop();
    expect(hiddenSummaries(h.win, h.island as any)).toEqual([]);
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
