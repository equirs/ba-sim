/**
 * The game's own numbers, which are the same for every strategy: how long stalls last, when calls change, what hits
 * deal and how far things reach. Counts that depend on the wave are on `GameView`, e.g. `runnersTotal`.
 *
 * @module ba-sim/mechanics
 * @category Core
 */

import type { EggItem, Food, ItemKind, StallName, WeaponKind } from "./core/items";
import { TICK } from "./core/time";

// the sim plays by these numbers too, so a change here changes the game

/**
 * How many ticks each stall holds the wave. A skillcape emote started while moving holds it a tick longer. The
 * achievement cape's needs 2 clear tiles south of the player.
 *
 * @example
 * ```ts
 * // the click that ends a strength cape's stall on 66.0
 * yield* a.waitUntilTime(66.0 - (STALL_TICKS["strength-cape"] + 1) * TICK);
 * ```
 *
 * @category Stalls and calls
 */
export const STALL_TICKS: Readonly<Record<StallName, number>> = {
  "achievement-cape": 32,
  "cooking-cape": 25,
  "smithing-cape": 20,
  "woodcutting-cape": 20,
  "quest-cape": 15,
  "strength-cape": 15,
  "sailing-cape": 15,
  "herblore-cape": 14,
  "crafting-cape": 13,
  "fletching-cape": 13,
  "construction-cape": 12,
  "hunter-cape": 12,
  "fishing-cape": 12,
  "farming-cape": 10,
  "prayer-cape": 10,
  "runecrafting-cape": 10,
  "ranging-cape": 9,
  "banana-cape": 9,
  "defence-cape": 8,
  "max-cape": 8,
  "mining-cape": 8,
  "agility-cape": 7,
  "firemaking-cape": 7,
  "attack-cape": 6,
  "hitpoints-cape": 6,
  "slayer-cape": 5,
  "magic-cape": 5,
  "thieving-cape": 5,
  "mind-shield": 1,
  "elemental-shield": 1,
  commorb: 2,
  "nuffs-study": 2,
  shrink: 3,
  "book-of-egg": 6,
  "uri-emote": 12,
  "fetch-rock": 18,
  "stay-rock": 17,
  "stroke-rock": 5,
  "wrong-pin-2x": 20,
  "wrong-pin-3x": 30,
};

/**
 * Returns whether the stall is a skillcape's emote.
 *
 * @category Stalls and calls
 */
export function isCapeStall(name: StallName): boolean {
  return name.endsWith("-cape");
}

/**
 * The time the first call changes, if no stall holds it.
 *
 * @category Stalls and calls
 */
export const FIRST_CALL_CHANGE = 30.6;
/**
 * The time the second call changes, if no stall holds it.
 *
 * @category Stalls and calls
 */
export const SECOND_CALL_CHANGE = 60.6;
/**
 * The ticks between spawn checks, when penance spawn and the wave can end.
 *
 * @category Stalls and calls
 */
export const SPAWN_INTERVAL_TICKS = 10;
/**
 * {@link SPAWN_INTERVAL_TICKS} in seconds.
 *
 * @category Stalls and calls
 */
export const SPAWN_INTERVAL_SECONDS = SPAWN_INTERVAL_TICKS * TICK;

/**
 * How far players see penance, items and each other.
 *
 * @category Ranges
 */
export const RENDER_DISTANCE = 15;
/**
 * Each weapon's range on Rapid, or 1 for melee. Longrange adds 2, up to 10.
 *
 * @category Ranges
 */
export const WEAPON_RANGES: Readonly<Record<WeaponKind, number>> = {
  "3rd-age-bow": 9,
  "venator-bow": 6,
  "dark-bow": 10,
  "magic-shortbow-i": 7,
  "dragon-claws": 1,
  "burning-claws": 1,
  "toxic-blowpipe": 5,
  "scorching-bow": 10,
};
/**
 * How far the venator bow's arrows bounce from the npc they hit.
 *
 * @category Ranges
 */
export const BOUNCE_RANGE = 2;
/** @category Ranges */
export const SPELL_RANGE = 10;

/** @category Items */
export const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];
/**
 * Returns whether the item is a defender's food, e.g. one of the tile's `groundAt`.
 *
 * @category Items
 */
export function isFood(kind: ItemKind): kind is Food {
  return FOODS.some((food) => food === kind);
}
/**
 * The eggs, from the most useful to shoot. Reds need no converting, and greens one round less than blues.
 *
 * @category Items
 */
export const EGG_ITEMS: readonly EggItem[] = ["red-egg", "green-egg", "blue-egg"];
/**
 * The runners a repaired trap can kill before it breaks.
 *
 * @category Items
 */
export const TRAP_CHARGES = 2;

/**
 * The eggs of one color the hoppers hold between them.
 *
 * @category Cannon
 */
export const HOPPER_CAP = 5;
/**
 * How far a launcher reaches.
 *
 * @category Cannon
 */
export const CANNON_RANGE = 15;
/**
 * What a red egg deals to its target.
 *
 * @category Cannon
 */
export const RED_DAMAGE = 3;
/**
 * How far from its target an egg splashes.
 *
 * @category Cannon
 */
export const SPLASH_RADIUS = 3;

/**
 * Returns the ticks an egg flies over the distance. Greens and blues hit as they land, and reds a tick later.
 *
 * @category Cannon
 */
export function eggFlightTicks(distance: number): number {
  // it lands on the first tick after its 100 + 5 * distance client cycles, so exactly 4 ticks makes 5
  return Math.floor((100 + 5 * distance) / 30) + 1;
}

/**
 * The side of the square zones the arena splits into, in tiles, which order runners' food searches and the cannon's
 * targets.
 *
 * @category Penance
 */
export const ZONE_SIZE = 8;
/**
 * What a poisoned food's hit deals, and the first poison hits after it.
 *
 * @category Penance
 */
export const FOOD_DAMAGE = 4;
/**
 * The ticks between a healer's poison hits.
 *
 * @category Penance
 */
export const POISON_INTERVAL_TICKS = 5;
/**
 * The poison hits before their damage drops by 1.
 *
 * @category Penance
 */
export const HITS_PER_POISON_LEVEL = 5;
/**
 * The ticks between the hitpoints a healer regenerates, from the tick after it spawns.
 *
 * @category Penance
 */
export const HEALER_REGEN_INTERVAL_TICKS = 100;
/**
 * The ticks a runner's core timer takes to start over (see `coreTimer`).
 *
 * @category Penance
 */
export const RUNNER_CORE_TICKS = 5;
/**
 * The ticks a runner's hunt timer takes to start over (see `huntTimer`).
 *
 * @category Penance
 */
export const RUNNER_HUNT_TICKS = 3;
/**
 * How close food has to be for a runner's search to find any, at defender level 2 and up.
 *
 * @category Penance
 */
export const RUNNER_HUNT_RANGE = 5;
/**
 * The `RUNNER_HUNT_RANGE` at defender level 1.
 *
 * @category Penance
 */
export const LEVEL_1_HUNT_RANGE = 4;
