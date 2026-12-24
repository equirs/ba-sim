import type { Food, PoisonFood } from "./items";

/**
 * A tile in region-local coordinates, with y increasing to the north.
 *
 * @category Tiles and game terms
 */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

/** @category Tiles and game terms */
export type Role = "defender" | "attacker" | "healer" | "collector";

/**
 * A place in the scroll order, from the scroller in slot 1 to the defender in slot 5.
 *
 * @category Tiles and game terms
 */
export type Slot = 1 | 2 | 3 | 4 | 5;

/**
 * A team format, e.g. "DuoAtt" for two attackers.
 *
 * @category Tiles and game terms
 */
export type Format = "DuoAtt" | "4Man" | "DuoHeal";

/** @category Tiles and game terms */
export type EggColor = "red" | "green" | "blue";

/**
 * The kind of penance a shot aims at.
 *
 * @category What a player can do
 */
export type EggAim = "runner" | "healer" | "fighter" | "ranger";

/**
 * The style an attacker is called, which the collector tells them.
 *
 * @category Tiles and game terms
 */
export type AttackStyle = "accurate" | "aggressive" | "defensive" | "controlled";

/**
 * A call a horn tells a partner: the attacker's egg, the collector's style, the healer's food or the defender's poison.
 *
 * @category Tiles and game terms
 */
export type HornCall = "red-egg" | "green-egg" | "blue-egg" | AttackStyle | Food | PoisonFood;

/**
 * A channel a player types in. Public chat reaches players in render range, and the team shares one friends chat.
 *
 * @category Tiles and game terms
 */
export type ChatChannel = "public" | "friends";

/**
 * A direction a runner can move freely in, away from the trail.
 *
 * @category Tiles and game terms
 */
export type Direction = "south" | "west" | "east";

/** @category Tiles and game terms */
export type TrapName = "east" | "west";

/**
 * The weapons whose spec can kill a fighter or ranger outright.
 *
 * @category What a player can do
 */
export type KillingSpec = "dragon-claws" | "burning-claws" | "magic-shortbow-i";
