import { describe, expect, test } from "bun:test";
import { parseMessage, stripBlocks } from "../src/shared/parse";
import { fold, renderCurrentInfo } from "../src/shared/engine";
import { applyBondChange, newBond, threshold, tierLabel } from "../src/shared/bonds";

const delta = (...lines: string[]) => `Narration here.\n\n<details><summary>📓 Δ</summary>\n${lines.join("<br>\n")}\n</details>\n\n<cyoa>1. Go</cyoa>`;

describe("parser", () => {
  test("reads delta lines", () => {
    const ops = parseMessage(delta("+T JohDav contract dispute: unresolved", "-D2", "~R1 Elen lies about the key", "H 21:40", "S sleep debt: 1 night", "I +rope", "B Elen(tsun)↔JohDav s+2 g+1 ! [pine]"))!;
    expect(ops.map((o) => o.op)).toEqual(["note.add", "note.drop", "note.edit", "scene.set", "scene.set", "inv.add", "bond"]);
    const b = ops[6] as Extract<typeof ops[number], { op: "bond" }>;
    expect(b.change).toMatchObject({ a: "Elen", b: "JohDav", tropesA: ["tsun"], sparks: 2, grudge: 1, milestone: true, families: ["pine"] });
    expect(b.change.tropesB).toBeUndefined();
  });

  test("legacy notebook and 💚 blocks become snapshots", () => {
    const text = `x<details><summary>📓 GM'S NOTEBOOK · #4</summary>\n- [R] Palette: MarCro=#4a90e2 Reg2 Sharp, SarJen=#e06c75 Reg0 Deadpan<br>\n- [T] JohDav contract dispute: unresolved<br>\n- [D] hour 21:00 ok\n</details>
<details><summary>💚</summary>Elen(tsun)↔JohDav(yan,kuu) +6/3/0 rom [pine], Elen↔MarSmi -4/2/1 [foe]</details>`;
    const { state } = fold([{ id: "m1", text }], 15);
    expect(state.palette).toEqual({ MarCro: "#4a90e2 Reg2 Sharp", SarJen: "#e06c75 Reg0 Deadpan" });
    expect(state.notes.map((n) => n.id)).toEqual(["T1", "D1"]);
    expect(state.bonds).toHaveLength(2);
    expect(state.bonds[0]).toMatchObject({ bond: 6, sparks: 3, grudge: 0, rom: true, families: ["pine"], tropesB: ["yan", "kuu"] });
    expect(state.bonds[1]).toMatchObject({ bond: -4, sparks: 2, grudge: 1, families: ["foe"] });
  });

  test("each full notebook snapshot restarts note numbering", () => {
    const full = (n: number) => `<details><summary>📓 GM'S NOTEBOOK · #${n}</summary>\n- [T] thread a<br>\n- [T] thread b\n</details>`;
    const msgs = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, text: full(i + 1) }));
    msgs.push({ id: "d", text: delta("+T thread c") });
    const { state } = fold(msgs, 15);
    expect(state.notes.map((n) => n.id)).toEqual(["T1", "T2", "T3"]);
  });

  test("strip removes only tracker blocks", () => {
    const out = stripBlocks(delta("+T x"));
    expect(out).toContain("Narration here.");
    expect(out).toContain("<cyoa>");
    expect(out).not.toContain("Δ");
    expect(stripBlocks("<details><summary>Spoiler</summary>keep</details>")).toContain("keep");
  });

  test("messages without blocks are not turns", () => {
    expect(parseMessage("just prose")).toBeNull();
  });
});

describe("fold and rollback", () => {
  const chat = [
    { id: "u1", text: "hello" },
    { id: "a1", text: delta("+T Find the ledger", "+D check hour", "B Elen↔JohDav s+2") },
    { id: "u2", text: "next" },
    { id: "a2", text: delta("-D1", "~T1 Ledger found in the safe", "B Elen↔JohDav s+1") },
  ];

  test("applies turns in order", () => {
    const { state, turnMessages } = fold(chat, 15);
    expect(state.turn).toBe(2);
    expect(turnMessages).toEqual(["a1", "a2"]);
    expect(state.notes).toEqual([expect.objectContaining({ id: "T1", text: "Ledger found in the safe" })]);
    expect(state.bonds[0]).toMatchObject({ bond: 0, sparks: 3 });
  });

  test("a different swipe replaces exactly that reply's changes", () => {
    const swiped = [...chat.slice(0, 3), { id: "a2", text: delta("+T Elen hides the ledger") }];
    const { state } = fold(swiped, 15);
    expect(state.notes.map((n) => `${n.id} ${n.text}`)).toEqual(["T1 Find the ledger", "D1 check hour", "T2 Elen hides the ledger"]);
    expect(state.bonds[0]!.sparks).toBe(2);
  });

  test("deleting a reply reverts it", () => {
    const { state } = fold(chat.slice(0, 3), 15);
    expect(state.turn).toBe(1);
    expect(state.notes.map((n) => n.id)).toEqual(["T1", "D1"]);
  });

  test("upToTurn gives earlier snapshots", () => {
    expect(fold(chat, 15, 1).state.notes.map((n) => n.id)).toEqual(["T1", "D1"]);
  });

  test("notebook is pruned past the cap, reminders last", () => {
    const lines = ["+R keep me", ...Array.from({ length: 5 }, (_, i) => `+T thread ${i}`)];
    const { state } = fold([{ id: "a", text: delta(...lines) }], 4);
    expect(state.notes).toHaveLength(4);
    expect(state.notes[0]!.id).toBe("R1");
    expect(state.warnings.length).toBe(2);
  });

  test("Current Info lists ids and the syntax sheet", () => {
    const info = renderCurrentInfo(fold(chat, 15).state, true);
    expect(info).toContain("T1 Ledger found in the safe");
    expect(info).toContain("Elen↔JohDav 0/3/0");
    expect(info).toContain("<ledger>");
  });
});

describe("bond rules", () => {
  const warn = () => {};

  test("base thresholds by tier, floor 2", () => {
    const b = newBond("A", "B");
    expect(threshold(b)).toBe(4);
    b.bond = 6;
    expect(threshold(b)).toBe(6);
    b.bond = 12;
    expect(threshold(b)).toBe(8);
    b.bond = 0;
    b.tropesA = ["dere"];
    b.tropesB = ["kuro"];
    b.families = ["crew", "prot"];
    expect(threshold(b)).toBe(2);
  });

  test("tiers from +12 use platonic names unless rom", () => {
    expect([12, 15, 18, 20].map((v) => tierLabel(v))).toEqual(["ride-or-die", "chosen family", "vow offered", "unbreakable vow"]);
    expect([12, 15, 18, 20].map((v) => tierLabel(v, true))).toEqual(["intimate", "devoted", "proposal-ready", "bonded for life"]);
    expect(tierLabel(10)).toBe(tierLabel(10, true));
  });

  test("trope and family offsets stack", () => {
    const b = newBond("Elen", "JohDav");
    b.bond = 6;
    b.tropesA = ["tsun"];
    b.families = ["pine"];
    expect(threshold(b)).toBe(9);
  });

  test("Sparks cap +2, milestone +4, Grudge≥3 cap +1", () => {
    const b = newBond("A", "B");
    b.bond = 6;
    applyBondChange(b, { a: "A", b: "B", sparks: 5 }, warn);
    expect(b.sparks).toBe(2);
    applyBondChange(b, { a: "A", b: "B", sparks: 4, milestone: true }, warn);
    expect(b).toMatchObject({ bond: 7, sparks: 0 });
    b.grudge = 3;
    applyBondChange(b, { a: "A", b: "B", sparks: 2 }, warn);
    expect(b.sparks).toBe(1);
  });

  test("Sparks reaching threshold → BOND +1, Sparks 0", () => {
    const b = newBond("A", "B");
    applyBondChange(b, { a: "A", b: "B", sparks: 2 }, warn);
    applyBondChange(b, { a: "A", b: "B", sparks: 2 }, warn);
    expect(b).toMatchObject({ bond: 1, sparks: 0 });
  });

  test("Grudge 5 → BOND -1 and reset; yan holds and turns obsessive", () => {
    const b = newBond("A", "B");
    b.bond = 5;
    b.grudge = 4;
    applyBondChange(b, { a: "A", b: "B", grudge: 1 }, warn);
    expect(b).toMatchObject({ bond: 4, grudge: 0 });
    const y = newBond("A", "B");
    y.bond = 5;
    y.grudge = 4;
    y.tropesB = ["yan"];
    applyBondChange(y, { a: "A", b: "B", grudge: 1 }, warn);
    expect(y).toMatchObject({ bond: 5, grudge: 0, obsessive: true });
  });

  test("betrayal at +12 drops 3 and locks climbing until repair", () => {
    const b = newBond("A", "B");
    b.bond = 13;
    applyBondChange(b, { a: "A", b: "B", betray: true }, warn);
    expect(b).toMatchObject({ bond: 10, needsRepair: true });
    b.sparks = 5;
    applyBondChange(b, { a: "A", b: "B", sparks: 2 }, warn);
    expect(b.bond).toBe(10);
    applyBondChange(b, { a: "A", b: "B", repair: true }, warn);
    expect(b.needsRepair).toBe(false);
    expect(b.bond).toBe(11);
  });

  test("family caps: obst ≤ +11, fate ≥ -1, foe Grudge ≤ 3 and repair converts once", () => {
    const o = newBond("A", "B");
    o.families = ["obst"];
    applyBondChange(o, { a: "A", b: "B", bond: 30 }, warn);
    expect(o.bond).toBe(11);
    const f = newBond("A", "B");
    f.families = ["fate"];
    applyBondChange(f, { a: "A", b: "B", bond: -8 }, warn);
    expect(f.bond).toBe(-1);
    const foe = newBond("A", "B");
    foe.families = ["foe"];
    applyBondChange(foe, { a: "A", b: "B", grudge: 9 }, warn);
    expect(foe.grudge).toBe(3);
    applyBondChange(foe, { a: "A", b: "B", repair: true }, warn);
    expect(foe).toMatchObject({ grudge: 0, sparks: 2, foeRepairUsed: true });
  });

  test("reversed pair order updates the same bond and its correct side", () => {
    const { state } = fold([
      { id: "a", text: delta("B Elen(tsun)↔JohDav s+1") },
      { id: "b", text: delta("B JohDav(yan)↔Elen s+1") },
    ], 15);
    expect(state.bonds).toHaveLength(1);
    expect(state.bonds[0]).toMatchObject({ a: "Elen", tropesA: ["tsun"], tropesB: ["yan"], sparks: 2 });
  });

  test("unknown trope codes are ignored with a warning", () => {
    const { state } = fold([{ id: "a", text: delta("B Elen(sparkly)↔JohDav s+1") }], 15);
    expect(state.bonds[0]!.tropesA).toEqual([]);
    expect(state.warnings.some((w) => w.includes("sparkly"))).toBe(true);
  });
});

describe("manual edits", () => {
  const chat = [
    { id: "a1", index: 0, text: delta("+T one", "B Elen↔JohDav s+2") },
    { id: "u1", index: 1, text: "next" },
    { id: "a2", index: 2, text: delta("+T two") },
  ];
  const edit = (after: string, afterIndex: number, ...lines: string[]) => ({ id: after + lines[0], after, afterIndex, lines, at: afterIndex });

  test("apply after their anchor without adding a turn", () => {
    const { state } = fold(chat, 15, undefined, [edit("u1", 1, "B Elen(tsun)↔JohDav =9/1/0 [crew] rom", "~T1 edited", "+R by hand")]);
    expect(state.turn).toBe(2);
    expect(state.bonds[0]).toMatchObject({ bond: 9, sparks: 1, rom: true, families: ["crew"], tropesA: ["tsun"] });
    expect(state.notes.map((n) => `${n.id} ${n.text}`)).toEqual(["T1 edited", "R1 by hand", "T2 two"]);
  });

  test("survive a reroll of the anchor and clear tags with empty lists", () => {
    const e = [edit("a2", 2, "B Elen(tsun)↔JohDav =3/0/0 [crew]"), edit("a2", 2, "B Elen()↔JohDav =3/0/0 [] -rom")];
    e[1]!.at = 5;
    const { state } = fold(chat.slice(0, 2), 15, undefined, e);
    expect(state.bonds[0]).toMatchObject({ bond: 3, tropesA: [], families: [], rom: false });
  });
});
