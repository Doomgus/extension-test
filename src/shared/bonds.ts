import type { Bond, BondChange } from "./types";

/**
 * Deterministic part of the <bonds> rules. The model reports what happened
 * (Sparks/Grudge deltas and flags); this module applies thresholds, offsets,
 * caps, conversions and clamps so the numbers can't drift.
 *
 * Behavioural rules (how a tsun deflects, when a beat fits the scene) stay
 * with the model; only numeric effects are enforced here.
 */

export const BOND_MIN = -10;
export const BOND_MAX = 20;

export const TROPES = new Set([
  "tsun", "yan", "kuu", "dan", "dere", "kuro", "gesu", "shitto", "utsu",
  "kiri", "kire", "deretsun", "usodere", "kokudere",
]);
export const FAMILIES = new Set(["foe", "pine", "prot", "obst", "fake", "hist", "fate", "crew", "comp"]);

export function pairKey(a: string, b: string): string {
  return `${a}↔${b}`;
}

export function samePair(bond: Bond, a: string, b: string): boolean {
  return (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a);
}

export function newBond(a: string, b: string): Bond {
  return {
    key: pairKey(a, b), a, b, tropesA: [], tropesB: [],
    bond: 0, sparks: 0, grudge: 0, rom: false, families: [],
    needsRepair: false, foeRepairUsed: false, obsessive: false,
  };
}

/**
 * Tier name for a BOND value. From +12 up the prompt's tiers have a platonic
 * and a romantic branch; pairs without rom get the platonic wording.
 */
export function tierLabel(bond: number, rom = false): string {
  if (bond <= -9) return "vendetta";
  if (bond <= -6) return "malice";
  if (bond <= -4) return "hostile";
  if (bond <= -2) return "cold";
  if (bond <= 1) return "neutral";
  if (bond <= 4) return "cordial";
  if (bond <= 8) return "warm";
  if (bond <= 11) return "close";
  if (bond <= 14) return rom ? "intimate" : "ride-or-die";
  if (bond <= 17) return rom ? "devoted" : "chosen family";
  if (bond <= 19) return rom ? "proposal-ready" : "vow offered";
  return rom ? "bonded for life" : "unbreakable vow";
}

function tropeOffset(code: string, b: Bond): number {
  switch (code) {
    case "tsun": return b.bond < 9 ? 1 : 0;
    case "yan": return b.bond <= 7 ? -1 : 0;
    case "dan": return b.bond <= 3 ? 2 : 0;
    case "dere": return -1;
    case "kuro": return -1;
    case "utsu": return b.bond < 5 ? 1 : 0;
    case "kokudere": return b.rom ? -1 : 0;
    default: return 0;
  }
}

const FAMILY_OFFSET: Record<string, number> = { pine: 2, crew: -1, prot: -1 };

/** Sparks needed for the next BOND point, with every offset applied (floor 2). */
export function threshold(b: Bond): number {
  let t = b.bond <= 3 ? 4 : b.bond <= 11 ? 6 : 8;
  for (const code of [...b.tropesA, ...b.tropesB]) t += tropeOffset(code, b);
  for (const fam of b.families) t += FAMILY_OFFSET[fam] ?? 0;
  if (b.grudge >= 3) t += 3;
  return Math.max(2, t);
}

function hasTrope(b: Bond, code: string): boolean {
  return b.tropesA.includes(code) || b.tropesB.includes(code);
}

function clampBond(b: Bond): void {
  let max = BOND_MAX;
  let min = BOND_MIN;
  if (b.families.includes("obst")) max = Math.min(max, 11);
  if (b.families.includes("fate")) min = Math.max(min, -1);
  b.bond = Math.max(min, Math.min(max, b.bond));
}

function validCodes(list: string[], allowed: Set<string>, max: number, warn: (m: string) => void, where: string): string[] {
  const ok = list.filter((c) => {
    if (allowed.has(c)) return true;
    warn(`${where}: unknown code "${c}" ignored`);
    return false;
  });
  if (ok.length > max) warn(`${where}: more than ${max} codes, kept the first ${max}`);
  return [...new Set(ok)].slice(0, max);
}

/**
 * Apply one turn's change for a pair. All changes for the same pair in one
 * turn should be merged by the caller first so per-turn caps hold.
 */
export function applyBondChange(b: Bond, c: BondChange, warn: (m: string) => void): void {
  const flip = b.a === c.b && b.b === c.a;
  const tA = flip ? c.tropesB : c.tropesA;
  const tB = flip ? c.tropesA : c.tropesB;
  if (tA) b.tropesA = validCodes(tA, TROPES, 2, warn, `${b.a} tropes`);
  if (tB) b.tropesB = validCodes(tB, TROPES, 2, warn, `${b.b} tropes`);
  if (c.families) b.families = validCodes(c.families, FAMILIES, 2, warn, `${b.key} family`);
  if (c.rom !== undefined) b.rom = c.rom;

  if (c.absolute) {
    if (c.repair) {
      b.needsRepair = false;
      b.obsessive = false;
    }
    [b.bond, b.sparks, b.grudge] = c.absolute;
    b.sparks = Math.max(0, b.sparks);
    b.grudge = Math.max(0, b.grudge);
    clampBond(b);
    return;
  }

  const before = b.bond;

  if (c.repair) {
    if (b.families.includes("foe") && b.grudge > 0 && !b.foeRepairUsed) {
      b.sparks += 2;
      b.foeRepairUsed = true;
    }
    b.grudge = 0;
    b.needsRepair = false;
    b.obsessive = false;
  }

  if (c.grudge) {
    b.grudge = Math.max(0, b.grudge + c.grudge);
    if (b.families.includes("foe")) b.grudge = Math.min(3, b.grudge);
  }

  if (c.sparks) {
    let s = c.sparks;
    const cap = c.milestone ? 4 : b.grudge >= 3 ? 1 : 2;
    if (s > cap) {
      warn(`${b.key}: Sparks +${s} capped to +${cap}${c.milestone ? " (milestone)" : ""}`);
      s = cap;
    }
    b.sparks = Math.max(0, b.sparks + s);
  }

  if (c.bond) b.bond += c.bond;
  if (c.betray && b.bond >= 12) b.bond -= 3;

  if (b.grudge >= 5) {
    if (hasTrope(b, "yan")) b.obsessive = true;
    else b.bond -= 1;
    b.grudge = 0;
  }

  clampBond(b);
  if (before - b.bond >= 2) b.needsRepair = true;

  const t = threshold(b);
  if (b.sparks >= t) {
    if (b.needsRepair) {
      warn(`${b.key}: Sparks reached ${t} but BOND is locked until a sincere repair`);
    } else {
      b.bond += 1;
      b.sparks = 0;
      clampBond(b);
    }
  }
}

/** Merge several same-turn changes for one pair into one. */
export function mergeChanges(changes: BondChange[]): BondChange {
  const out: BondChange = { a: changes[0]!.a, b: changes[0]!.b };
  for (const c of changes) {
    const flip = c.a === out.b && c.b === out.a;
    const tA = flip ? c.tropesB : c.tropesA;
    const tB = flip ? c.tropesA : c.tropesB;
    if (tA) out.tropesA = tA;
    if (tB) out.tropesB = tB;
    if (c.families) out.families = c.families;
    if (c.rom !== undefined) out.rom = c.rom;
    if (c.absolute) out.absolute = c.absolute;
    if (c.sparks) out.sparks = (out.sparks ?? 0) + c.sparks;
    if (c.grudge) out.grudge = (out.grudge ?? 0) + c.grudge;
    if (c.bond) out.bond = (out.bond ?? 0) + c.bond;
    out.milestone ||= c.milestone;
    out.repair ||= c.repair;
    out.betray ||= c.betray;
  }
  return out;
}

export function formatBond(b: Bond): string {
  const side = (h: string, t: string[]) => (t.length ? `${h}(${t.join(",")})` : h);
  const sign = b.bond > 0 ? `+${b.bond}` : `${b.bond}`;
  let s = `${side(b.a, b.tropesA)}↔${side(b.b, b.tropesB)} ${sign}/${b.sparks}/${b.grudge}`;
  if (b.rom) s += " rom";
  if (b.families.length) s += ` [${b.families.join(",")}]`;
  return s;
}
