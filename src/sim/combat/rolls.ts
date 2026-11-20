import type { PotionKind } from "../items";
import type { Rng } from "../rng";
import type { Bonuses } from "./gear";
import type { WeaponStyle } from "./weapons";

// every player has 99s, and BA turns prayers off
const LEVEL = 99;

/** A player's combat levels as they attack, boosted or not. */
export interface CombatLevels {
  readonly attack: number;
  readonly strength: number;
  readonly ranged: number;
  readonly defence: number;
}

/**
 * Returns the levels at 99, boosted by the potions drunk: divine super combat (5 + 15%) and divine ranging (4 + 10%).
 * Divine potions hold the boost without draining for longer than a wave.
 */
export function combatLevels(drunk: ReadonlySet<PotionKind>): CombatLevels {
  const melee = drunk.has("divine-super-combat") ? LEVEL + 5 + Math.floor((LEVEL * 15) / 100) : LEVEL;
  const ranged = drunk.has("divine-ranging") ? LEVEL + 4 + Math.floor(LEVEL / 10) : LEVEL;
  return { attack: melee, strength: melee, ranged, defence: melee };
}

/** The void set worn, if any, by its helm. Elite pieces are assumed, since the sim has no others. */
export type VoidSet = "ranged" | "melee" | null;

/** A player's rolls with their gear and style. */
export interface AttackRolls {
  readonly attackRoll: number;
  readonly maxHit: number;
}

/** Returns an NPC's defence roll. Penance have no defence bonuses. */
export function npcDefenceRoll(defenceLevel: number): number {
  return (defenceLevel + 9) * 64;
}

/** Returns whether an attack roll beats the defence roll, each rolled from 0 to its value. */
export function rollsHit(rng: Rng, attackRoll: number, defenceRoll: number): boolean {
  return rng.nextInt(attackRoll + 1) > rng.nextInt(defenceRoll + 1);
}

/** Returns the damage of a hit that landed, from 0 to the max hit. */
export function rollDamage(rng: Rng, maxHit: number): number {
  return rng.nextInt(maxHit + 1);
}

export function rangedRolls(bonuses: Bonuses, style: WeaponStyle, voidSet: VoidSet, levels: CombatLevels): AttackRolls {
  const level = levels.ranged + (style.stance === "accurate" ? 3 : 0) + 8;
  const attack = voidSet === "ranged" ? Math.floor((level * 11) / 10) : level;
  // elite void adds 12.5% ranged damage
  const strength = voidSet === "ranged" ? Math.floor((level * 9) / 8) : level;
  return { attackRoll: attack * (bonuses.ranged + 64), maxHit: maxHit(strength, bonuses.rangedStrength) };
}

export function meleeRolls(bonuses: Bonuses, style: WeaponStyle, voidSet: VoidSet, levels: CombatLevels): AttackRolls {
  const { stance } = style;
  const attackLevel = levels.attack + (stance === "accurate" ? 3 : stance === "controlled" ? 1 : 0) + 8;
  const strengthLevel = levels.strength + (stance === "aggressive" ? 3 : stance === "controlled" ? 1 : 0) + 8;
  const boost = (level: number) => (voidSet === "melee" ? Math.floor((level * 11) / 10) : level);
  const bonus = style.type === "stab" ? bonuses.stab : bonuses.slash;
  return { attackRoll: boost(attackLevel) * (bonus + 64), maxHit: maxHit(boost(strengthLevel), bonuses.strength) };
}

/** Returns the magic shortbow (i) spec's rolls, whose max hit counts only the level and the arrows' strength. */
export function snapshotRolls(normal: AttackRolls, ammoStrength: number, rangedLevel: number): AttackRolls {
  // the wiki puts its accuracy at about 10/7 of normal, which is unverified
  return {
    attackRoll: Math.floor((normal.attackRoll * 10) / 7),
    maxHit: Math.floor(0.5 + ((rangedLevel + 10) * (ammoStrength + 64)) / 640),
  };
}

function maxHit(effectiveStrength: number, strengthBonus: number): number {
  return Math.floor(0.5 + (effectiveStrength * (strengthBonus + 64)) / 640);
}
