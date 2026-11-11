import type { AttackStyle } from "../calls";
import type { WeaponKind } from "../items";

/** A combat tab button's stance, which sets its level bonuses and, for melee, the call it counts as. */
export type Stance = "accurate" | "aggressive" | "controlled" | "defensive" | "rapid" | "longrange";

export interface WeaponStyle {
  readonly name: string;
  readonly type: "stab" | "slash" | "ranged";
  readonly stance: Stance;
}

export interface Weapon {
  /** Ticks between attacks on a style other than rapid. */
  readonly speed: number;
  /** The furthest attack in tiles, before longrange adds to it. Melee reaches 1. */
  readonly range: number;
  /** The styles by combat tab button, with null for a button the weapon lacks. */
  readonly styles: readonly (WeaponStyle | null)[];
  /** The special attack's energy cost in percent, if the weapon has one. */
  readonly specCost: number | null;
  /** Whether the weapon loads its own ammo, as the blowpipe's darts, which the sim never runs out of. */
  readonly ownAmmo?: boolean;
}

// RuneLite's WeaponType puts a bow's longrange on the fourth button and leaves the third empty
const BOW_STYLES: readonly (WeaponStyle | null)[] = [
  { name: "Accurate", type: "ranged", stance: "accurate" },
  { name: "Rapid", type: "ranged", stance: "rapid" },
  null,
  { name: "Longrange", type: "ranged", stance: "longrange" },
];

const CLAW_STYLES: readonly WeaponStyle[] = [
  { name: "Chop", type: "slash", stance: "accurate" },
  { name: "Slash", type: "slash", stance: "aggressive" },
  { name: "Lunge", type: "stab", stance: "controlled" },
  { name: "Block", type: "slash", stance: "defensive" },
];

const MAX_RANGE = 10;

// from the OSRS Wiki
export const WEAPONS: Record<WeaponKind, Weapon> = {
  "3rd-age-bow": { speed: 4, range: 9, styles: BOW_STYLES, specCost: null },
  "venator-bow": { speed: 5, range: 6, styles: BOW_STYLES, specCost: null },
  "dark-bow": { speed: 9, range: 10, styles: BOW_STYLES, specCost: null },
  "magic-shortbow-i": { speed: 4, range: 7, styles: BOW_STYLES, specCost: 50 },
  "dragon-claws": { speed: 4, range: 1, styles: CLAW_STYLES, specCost: 50 },
  // its darts never answer a call in BA, so it only tags
  "toxic-blowpipe": { speed: 3, range: 5, styles: BOW_STYLES, specCost: 50, ownAmmo: true },
};

/**
 * Returns the style of the combat tab button for the weapon. A button the weapon lacks falls back to its last style,
 * which is a stand-in: what the game does after a switch from a weapon with that button is unverified.
 */
export function styleOf(weapon: WeaponKind, button: number): WeaponStyle {
  const { styles } = WEAPONS[weapon];
  return styles[button] ?? styles.filter((style) => style !== null).at(-1)!;
}

export function isRanged(weapon: WeaponKind): boolean {
  return WEAPONS[weapon].styles[0]!.type === "ranged";
}

export function attackSpeed(weapon: WeaponKind, style: WeaponStyle): number {
  return WEAPONS[weapon].speed - (style.stance === "rapid" ? 1 : 0);
}

export function attackRange(weapon: WeaponKind, style: WeaponStyle): number {
  const { range } = WEAPONS[weapon];
  return style.stance === "longrange" ? Math.min(range + 2, MAX_RANGE) : range;
}

/** Returns the call a melee stance answers. Ranged stances answer none, since the arrows answer the call. */
export function calledStyleOf(stance: Stance): AttackStyle | null {
  return stance === "rapid" || stance === "longrange" ? null : stance;
}
