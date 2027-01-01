import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { Tile, TrapName } from "./game-terms";
import type { Food, ItemKind, PoisonFood } from "./items";
import type { PlayerApi, ScriptSteps } from "./player-api";

/**
 * What a defender script can see and do: the player API, plus food and trap actions.
 *
 * @category Basic actions
 */
export interface DefenderApi extends PlayerApi {
  /** @category Sending clicks */
  readonly clicks: DefenderClicks;
  /** @category Game and player */
  readonly heard: Food | null;
  /** @category Game and player */
  readonly toTell: PoisonFood | null;
  /** @category Waiting */
  hearCall(): ScriptSteps<Food>;
  /**
   * The food that doesn't match the heard call, e.g. for a trail nothing should eat. Throws before a call is heard.
   *
   * @category Food and items
   */
  readonly badFood: Food;
  /**
   * Stocks up and waits until the food is in the inventory.
   *
   * @example
   * ```ts
   * yield* d.waitUntilTime(0.6);
   * yield* d.stock();
   * ```
   *
   * @category Food and items
   */
  stock(): ScriptSteps;
  /**
   * Drops the first `count` items of the heard food, or of another kind if given, in one tick. If no food is heard yet,
   * a walking player stops and waits for it, then walks on with the drop.
   *
   * @example
   * ```ts
   * yield* d.drop(3);
   * yield* d.drop(1, d.badFood);
   * ```
   *
   * @category Food and items
   */
  drop(count: number, kind?: ItemKind): ScriptSteps;
  /**
   * Drops the heard food, or another kind if given, all at once when the player arrives. Given a next tile, walks on in
   * the same tick, after the drop lands. If that's a function, it picks the tile on arrival, or null to stay.
   *
   * @example
   * ```ts
   * yield* d.startWalking(NORTH_WEST_OF_TRAP);
   * // trap food, then on to the mainstack in the same tick
   * yield* d.dropOnArrival(4, HENKE_MAINSTACK);
   * // picks the next tile on arrival
   * yield* d.dropOnArrival(3, () => (d.game.runnersKilled > 0 ? TWO_EAST_OF_TRAP : null));
   * ```
   *
   * @category Food and items
   */
  dropOnArrival(count: number, thenWalkTo?: Tile | (() => Tile | null) | null, kind?: ItemKind): ScriptSteps;
  /**
   * Drops the heard food, or another kind if given, and walks on in the same tick, so it lands before the player moves.
   * If no food is heard yet, a walking player stops and waits for it.
   *
   * @example
   * ```ts
   * yield* d.dropAndWalk(1, SOUTH_EAST_OF_TRAP);
   * ```
   *
   * @category Food and items
   */
  dropAndWalk(count: number, to: Tile, kind?: ItemKind): ScriptSteps;
  /**
   * Repairs the trap, the east one by default, and waits until the repair finishes.
   *
   * @example
   * ```ts
   * if (d.game.traps.east.needsRepair) {
   *   yield* d.repair();
   * }
   * ```
   *
   * @category Food and items
   */
  repair(trap?: TrapName): ScriptSteps;
}

/**
 * The clicks any role can send, plus the ones for the defender dispenser and the traps.
 *
 * @category Basic actions
 */
export interface DefenderClicks extends Clicks {
  /** @category Food and items */
  stock(): Command;
  /**
   * Returns a Take option on the defender dispenser, which hands out five of the food.
   *
   * @category Food and items
   */
  takeFood(food: Food): Command;
  /**
   * Returns a repair of the trap, the east one by default.
   *
   * @category Food and items
   */
  repair(trap?: TrapName): Command;
}
