import type { DefenderApi, Food, ScriptSteps, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { EAST_TRAP, HENKE_MAINSTACK, WEST_LOGS, NORTH_OF_TRAP, TRAIL } from "../../tiles";
import { hideFromHealerSpawn } from "../penance/spawn-timing";

const FOODS: readonly Food[] = ["crackers", "tofu", "worms"];
// any tile far enough north of the dispenser
const NORTH_OF_DISPENSER = tile(34, 40);
const SOUTH_WEST_OF_LOGS = tile(WEST_LOGS.x - 2, WEST_LOGS.y - 2);
export const LURE = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 2);
/**
 * Where the mid start drops food next to the trap, which wave 5 picks up again.
 *
 * @category Openings
 */
export const PICKUP_FOOD_TILE = tile(44, 36);

/**
 * The earliest stock click after calling for the healer, which has the food in the inventory at 2.4.
 *
 * @category Openings
 */
export const PERFECT_STOCK_CLICK = 0.6;

/**
 * Returns the uncalled food the defender holds most of. Bad food dropped this way keeps enough of either for the next
 * call.
 *
 * @category Openings
 */
export function spareBadFood(d: DefenderApi): Food {
  const uncalled = FOODS.filter((food) => food !== d.heard);
  return uncalled.reduce((most, food) => (d.me.count(food) > d.me.count(most) ? food : most));
}

/**
 * Plays the mid start, which runs up the middle of the arena while the collector lures the 6s healer. Stocks after
 * calling, drops food on the way to the logs, hiding from the 12s healer by them, and the Henke mainstack. Then drops
 * food next to the trap and bad food on the lure tile. Walks on to the next tile as the lure lands, and returns the
 * kind of the food next to the trap. The bad food dropped is `d.badFood` unless `badFood` picks it.
 *
 * @example
 * ```ts
 * const trapFood = yield* midStart(d, 3, () => null);
 * ```
 *
 * @category Openings
 */
export function* midStart(
  d: DefenderApi,
  mainstackFood: number,
  afterLure: () => Tile | null,
  badFood: () => Food = () => d.badFood,
): ScriptSteps<Food> {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* dropOnTheWayToLogs(d, badFood);
  yield* d.take(WEST_LOGS, "logs");
  yield* dropHenkeMainstack(d, mainstackFood, badFood);
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilOn(PICKUP_FOOD_TILE);
  const food = yield* d.hearCall();
  // a tick before reaching the trap, so the food lands next to it
  yield* d.dropAndWalk(1, LURE, food);
  yield* d.dropOnArrival(1, afterLure, badFood());
  return food;
}

// each drop lands on the true tile it is clicked from, while running on
function* dropOnTheWayToLogs(d: DefenderApi, badFood: () => Food): ScriptSteps {
  yield* d.startWalking(NORTH_OF_DISPENSER);
  // the path runs north to (34,37), then north-west
  yield* d.startWalking(SOUTH_WEST_OF_LOGS);
  yield* d.waitUntilOn(tile(34, 37));
  yield* d.drop(1);
  yield* d.waitUntilOn(tile(28, 43));
  yield* d.drop(1, badFood());
  yield* d.waitUntilOn(SOUTH_WEST_OF_LOGS);
  // a perfect stock arrives a tick early
  yield* hideFromHealerSpawn(d, 12.0);
}

function* dropHenkeMainstack(d: DefenderApi, food: number, badFood: () => Food): ScriptSteps {
  yield* d.startWalking(TRAIL);
  yield* d.waitUntilOn(tile(34, 44));
  yield* d.drop(1, badFood());
  yield* d.waitUntilOn(HENKE_MAINSTACK);
  yield* d.drop(food, undefined, food);
}
