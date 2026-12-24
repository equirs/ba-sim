import type { Clicks } from "./clicks";
import type { Command } from "./commands";
import type { Food, HealerStock, PoisonFood } from "./items";
import type { PlayerApi, ScriptSteps } from "./player-api";

/**
 * The API for scripts in the healer role.
 *
 * @category Basic actions
 */
export interface HealerApi extends PlayerApi {
  /** @category Sending clicks */
  readonly clicks: HealerClicks;
  /** @category Game and player */
  readonly heard: PoisonFood | null;
  /** @category Game and player */
  readonly toTell: Food | null;
  /** @category Waiting */
  hearCall(): ScriptSteps<PoisonFood>;
  /**
   * Stocks up from the healer dispenser and waits until the food is in the inventory.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-healer",
   *   name: "My healer",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   *
   * @category Food and items
   */
  stockPoison(): ScriptSteps;
  /**
   * Takes a vial or five of a food from the healer dispenser and waits until it is in the inventory.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-overstock",
   *   name: "My overstock",
   *   role: "healer",
   *   waves: [6],
   *   *run(h) {
   *     yield* h.takePoison(yield* h.hearCall());
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   *
   * @category Food and items
   */
  takePoison(item: HealerStock): ScriptSteps;
  /**
   * Uses food on the healer with the spawn order, the called food unless given another, and waits until it is used or
   * the healer dies.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-spam",
   *   name: "My spam",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.stockPoison();
   *     yield* h.waitUntil(() => h.game.healers.length > 0);
   *     yield* h.feed(1);
   *   },
   * });
   * ```
   *
   * @category Food and items
   */
  feed(healer: number, food?: PoisonFood): ScriptSteps;
  /**
   * Casts alchemy on the healer horn with the explorer's ring, for 0 gp, which frees its slot. It applies on the next
   * tick and doesn't stop a walk. It does nothing once the horn is gone.
   *
   * @example
   * ```ts
   * import { healerScript } from "ba-sim";
   *
   * export default healerScript({
   *   id: "my-healer",
   *   name: "My healer",
   *   role: "healer",
   *   waves: [1],
   *   *run(h) {
   *     yield* h.alchHorn();
   *     yield* h.stockPoison();
   *   },
   * });
   * ```
   *
   * @category Food and items
   */
  alchHorn(spell?: "low" | "high"): ScriptSteps;
}

/**
 * The clicks any role can send, plus the ones for the healer dispenser and feeding healers.
 *
 * @category Basic actions
 */
export interface HealerClicks extends Clicks {
  /** @category Food and items */
  stockPoison(): Command;
  /**
   * Returns a Take option on the healer dispenser, which hands out a vial or five of a food.
   *
   * @category Food and items
   */
  takePoison(item: HealerStock): Command;
  /**
   * Returns a use of the food on the healer with the spawn order.
   *
   * @category Food and items
   */
  feed(healer: number, food: PoisonFood): Command;
}
