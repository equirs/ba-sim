import type { AttackStyle, CombatKind, ItemKind, KillingSpec, AttackerApi, WeaponKind } from "../../core/api";

const CALLS: readonly AttackStyle[] = ["accurate", "aggressive", "controlled", "defensive"];
const KINDS: readonly CombatKind[] = ["fighter", "ranger"];
const SPEC_COSTS: Readonly<Partial<Record<WeaponKind, number>>> = {
  "dragon-claws": 50,
  "burning-claws": 35,
  "magic-shortbow-i": 50,
};

/** Spec weapon that replaces the dragon claws when they're missing from the loadout. */
export type ClawFill = "burning-claws" | "msb";

/** What a spec goes out with: dragon claws, or what fills in for them. */
export type ClawSwitch = "dragon-claws" | ClawFill;

/** The target, call, and available gear for a spec. */
export interface SpecPlan {
  /** Returns gear to equip for the spec, aside from the weapon. */
  readonly wield: (fill: ClawFill, call: AttackStyle) => readonly ItemKind[];
  /** The type of npc the spec is for, absent if it doesn't matter. */
  readonly target?: CombatKind;
  /** The current call, optionally used to compute kill chance. */
  readonly call?: AttackStyle | null;
}

/**
 * Returns what the player claw specs with: dragon claws, else burning claws or the magic shortbow (i)'s spec, whichever
 * is more likely to kill with the player's gear. A player with neither claws nor the msb keeps claws.
 */
export function clawSwitchOf(a: AttackerApi, plan: SpecPlan): ClawSwitch {
  const burning = holds(a, "burning-claws");
  const msb = holds(a, "magic-shortbow-i");
  if (holds(a, "dragon-claws") || (!burning && !msb)) {
    return "dragon-claws";
  }
  if (burning && msb) {
    return killChance(a, "burning-claws", plan) >= killChance(a, "msb", plan) ? "burning-claws" : "msb";
  }
  return burning ? "burning-claws" : "msb";
}

/** Returns the claws the player has, dragon claws first. */
export function clawsOf(a: AttackerApi): WeaponKind {
  return holds(a, "dragon-claws") || !holds(a, "burning-claws") ? "dragon-claws" : "burning-claws";
}

/** Returns the energy the weapon's spec costs. */
export function specCostOf(weapon: WeaponKind): number {
  return SPEC_COSTS[weapon] ?? 50;
}

// the chance for the replacement spec to kill, averaged over the target(s) and call(s) in the plan
function killChance(a: AttackerApi, fill: ClawFill, { wield, target, call }: SpecPlan): number {
  const weapon: KillingSpec = fill === "msb" ? "magic-shortbow-i" : fill;
  const kinds = target === undefined ? KINDS : [target];
  const calls = call === undefined || call === null ? CALLS : [call];
  const chances = kinds.flatMap((kind) =>
    calls.map((style) => a.me.specKillChance(weapon, kind, style, wield(fill, style))),
  );
  return chances.reduce((sum, chance) => sum + chance, 0) / chances.length;
}

function holds(a: AttackerApi, weapon: WeaponKind): boolean {
  return a.me.weapon === weapon || a.me.count(weapon) > 0;
}
