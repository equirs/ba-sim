import type { Direction, Slot, Tile } from "./game-terms";
import type { ItemView } from "./game-view";

/** @category Reading game state */
export interface RunnerView {
  /**
   * The spawn order, from 1: the player's best guess for a runner that was out of render distance, or 0 when none fits.
   * See {@link RunnerView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the runner stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  readonly destination: Tile;
  /** The food the runner walks to eat, if any. */
  readonly target: ItemView | null;
  /** The tick of the runner's 10-tick cycle, from 1 on the tick it spawns. */
  readonly cycleTick: number;
  /**
   * The count that sets the cycle ticks the runner searches for food on: 1 on tick 4, 2 on ticks 2 and 5, 3 on ticks 3
   * and 6. It goes up by one at each cycle's start while a player renders the runner, back to 1 after 3.
   */
  readonly movementCount: number;
  readonly hitpoints: number;
  /** The eggs flying at the runner, with the tick each lands and its damage, not counting a red egg's splash. */
  readonly eggHits: readonly { readonly landsOn: number; readonly damage: number }[];
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** Whether its death already counted, as a zombie's from a blue egg does. */
  readonly deathCounted: boolean;
  /** How long it has stood still. A dying runner dies at 3. */
  readonly ticksStandingStill: number;
  readonly freeMovements: readonly Direction[];
  readonly spawnedOn: number;
}

/** @category Tiles and game terms */
export type CombatKind = "fighter" | "ranger";

/**
 * A hitsplat from a player's attack on a fighter or ranger. A wrong-style hit shows 0, and a right one never does.
 *
 * @category Reading game state
 */
export interface HitsplatView {
  readonly damage: number;
  readonly landedOn: number;
  /** The attacker's slot. */
  readonly by: Slot;
  /** The tick the attack started, which the attacker's animation shows. */
  readonly attackedOn: number;
}

/**
 * A penance fighter or ranger.
 *
 * @category Reading game state
 */
export interface CombatNpcView {
  readonly kind: CombatKind;
  /**
   * The spawn order among its kind, from 1: the player's best guess for one that was out of render distance, or 0 when
   * none fits. See {@link CombatNpcView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the npc stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  /** The seat of the player it attacks, if any, as its facing shows in game. */
  readonly target: Slot | null;
  /** Whether it stepped on the latest tick. */
  readonly moving: boolean;
  readonly hitpoints: number;
  /** Whether it is dying, or its health bar shows empty. */
  readonly dying: boolean;
  /** The tick a dying npc's death animation has played long enough to count it dead, or null while it lives. */
  readonly deadOn: number | null;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** The splats of players' attacks, oldest first. */
  readonly hitsplats: readonly HitsplatView[];
  readonly spawnedOn: number;
}

/**
 * A penance healer's target: a player's tile, or a runner by its spawn order.
 *
 * @category Reading game state
 */
export type HealerTargetView =
  { readonly kind: "player"; readonly position: Tile } | { readonly kind: "runner"; readonly id: number };

/** @category Reading game state */
export interface HealerView {
  /**
   * The spawn order, from 1: the player's best guess for a healer that was out of render distance, or 0 when none fits.
   * See {@link HealerView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the healer stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  readonly destination: Tile;
  /** The tile its next step leads to, which walls and players can make its own tile. */
  readonly nextPosition: Tile;
  readonly target: HealerTargetView | null;
  /** The hitpoints the player can tell from its health bars and the hitsplats seen since. */
  readonly hitpoints: number;
  /** The same as {@link HealerView.hitpoints}. */
  readonly estimatedHitpoints: number;
  readonly maxHitpoints: number;
  /** The damage of the next poison hit, as the player can tell from its hitsplats and food, or 0 when not poisoned. */
  readonly poisonDamage: number;
  /** The tick of the next poison hit, as the player times it from its hitsplats and food. */
  readonly nextPoisonHit: number;
  /** The damage of eggs that hit next tick, not counting a red egg's splash. */
  readonly eggDamageNextTick: number;
  /** The eggs flying at the healer, with the tick each lands and its damage, not counting a red egg's splash. */
  readonly eggHits: readonly { readonly landsOn: number; readonly damage: number }[];
  /** How many foods of the called type the player saw it eat. */
  readonly foodsEaten: number;
  readonly spawnedOn: number;
  /** The tick the player saw it enter its 8x8 zone, or the tick it came into view if it was already in the zone. */
  readonly zoneEnteredOn: number;
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** Whether its death already counted, as a zombie's from a blue egg does. */
  readonly deathCounted: boolean;
  /** Whether a blue egg revived it at 0 hitpoints. It can't die again until it regenerates. */
  readonly zombie: boolean;
  /** What it last sprayed and on which tick, as its spray shows, or null before its first spray. */
  readonly sprayed: { readonly kind: "player" | "runner"; readonly tick: number } | null;
}
