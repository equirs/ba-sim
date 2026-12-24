import type { AttackStyle, CombatKind, ItemKind, KillingSpec, AttackerApi, WeaponKind } from "../../core/api";

const CALLS: readonly AttackStyle[] = ["accurate", "aggressive", "controlled", "defensive"];
const KINDS: readonly CombatKind[] = ["fighter", "ranger"];
const SPEC_COSTS: Readonly<Partial<Record<WeaponKind, number>>> = {
  "dragon-claws": 50,
  "burning-claws": 35,
  "magic-shortbow-i": 50,
};

/** What fills a claw spec without dragon claws. */
export type ClawFill = "burning-claws" | "msb";

/** What a claw spec goes out with: dragon claws, or what fills in for them. */
export type ClawSwitch = "dragon-claws" | ClawFill;

/** What the claw spec is for, to compare what can fill it. */
export interface SpecPlan {
  /** Returns the items a switch to the fill wields besides its weapon, for the call. */
  readonly wield: (fill: ClawFill, call: AttackStyle) => readonly ItemKind[];
  /** The npc the spec is for, else both kinds count alike. */
  readonly target?: CombatKind;
  /** The call the spec answers, else every call counts alike. */
  readonly call?: AttackStyle | null;
}

/**
 * Returns what the player claw specs with: dragon claws, else burning claws or the magic shortbow (i)'s spec, whichever
 * kills the target more often with the player's gear. A player with neither claws nor the msb keeps claws.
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

// the fill's chance to kill, averaged over the targets and calls the plan leaves open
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
