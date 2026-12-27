import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { TrapName } from "./game-terms";
import type { Food, PoisonFood } from "./items";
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
   * Repairs the trap and waits until the repair finishes.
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
 * The clicks any role can send, plus the ones for the defender dispenser.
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
}
