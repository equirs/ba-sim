import type { Direction, Slot, Tile } from "./game-terms";
import type { ItemView } from "./game-view";

/** @category Reading game state */
export interface RunnerView {
  /**
   * The spawn order, from 1. After a runner leaves render distance, this is the player's best guess, or 0 if they can't
   * tell. See {@link RunnerView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the runner stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  /**
   * Where its walk ends, or null while it walks to food the player can't see. `runnerHeading` in
   * `ba-sim/utils/penance` guesses the rest.
   */
  readonly destination: Tile | null;
  /**
   * The food the runner walks to eat, if the player sees that food. Only the player who dropped it does, who is usually
   * the defender. `runnerFood` in `ba-sim/utils/penance` guesses it for teammates.
   */
  readonly target: ItemView | null;
  /** The tiles it walked since it set off for food the player can't see, its own last. Otherwise empty. */
  readonly trail: readonly Tile[];
  /** Goes up by one each tick, from 0 to 4 and then back to 0, which is when `npcInt` changes. Runners spawn on 0. */
  readonly coreTimer: number;
  /**
   * What the runner does until its core timer is next 0. It alternates between 0, when it can look for food, and 1,
   * when it takes a free movement. Bad food sets it to 4, and it counts down from there to the free movement.
   */
  readonly npcInt: number;
  /**
   * Whether the runner looks for food. It stops once it targets food or loses it, until `npcInt` is next 0. If the
   * player can't see the food, this only shows once the runner moves.
   */
  readonly hunting: boolean;
  /**
   * Goes up by one each tick while the runner is hunting and a player is in render distance, from 0 to 2 and then back
   * to 0, which is when it looks for food.
   */
  readonly huntTimer: number;
  readonly hitpoints: number;
  /** The eggs flying at the runner, with the tick each lands and its damage, not counting a red egg's splash. */
  readonly eggHits: readonly { readonly landsOn: number; readonly damage: number }[];
  readonly dying: boolean;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** Whether its death already counted. A zombie from a blue egg keeps this. */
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
   * The spawn order among its kind, from 1. After it leaves render distance, this is the player's best guess, or 0 if
   * they can't tell. See {@link CombatNpcView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the npc stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  /**
   * The way its model faces, in whole degrees clockwise from north, e.g. 90 for east. It turns with its target, or else
   * the way it last stepped. `likelyTarget` in `ba-sim/utils/penance` guesses the target from this.
   */
  readonly facing: number;
  /** Whether it stepped on the latest tick. */
  readonly moving: boolean;
  readonly hitpoints: number;
  /** Whether it is dying, or its health bar shows empty. */
  readonly dying: boolean;
  /** The tick its death counts, once its death animation has played for long enough, or null while it lives. */
  readonly deadOn: number | null;
  /** Whether a blue egg's stun holds it this tick. */
  readonly stunned: boolean;
  /** The splats of players' attacks, oldest first. */
  readonly hitsplats: readonly HitsplatView[];
  readonly spawnedOn: number;
}

/** @category Reading game state */
export interface HealerView {
  /**
   * The spawn order, from 1. After a healer leaves render distance, this is the player's best guess, or 0 if they can't
   * tell. See {@link HealerView.idCertain}.
   */
  readonly id: number;
  /** A number that stays the same while the healer stays in the player's render distance. */
  readonly sighting: number;
  /** Whether the player knows the spawn order for sure, e.g. from seeing it spawn and keeping it in view. */
  readonly idCertain: boolean;
  readonly position: Tile;
  /**
   * The tile its next step likely leads to, which walls and players can make its own tile. It goes toward the target it
   * seems to have from the way it faces, or else on the way it last stepped.
   */
  readonly nextPosition: Tile;
  /**
   * The way its model faces, in whole degrees clockwise from north, e.g. 90 for east. It turns with its target, or else
   * the way it last stepped. `likelyTarget` in `ba-sim/utils/penance` guesses the target from this.
   */
  readonly facing: number;
  /** The hitpoints the player can tell from its health bars and the hitsplats seen since. */
  readonly hitpoints: number;
  readonly maxHitpoints: number;
  /** The damage of the next poison hit, as the player can tell from its hitsplats and food, or 0 when not poisoned. */
  readonly poisonDamage: number;
  /** The tick of the next poison hit, as the player times it from its hitsplats and food. */
  readonly nextPoisonHitTick: number;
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
