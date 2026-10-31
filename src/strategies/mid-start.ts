import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../sim/arena-layout";
import type { Food } from "../sim/items";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { SecondsParam } from "../sim/scripting/script-info";
import type { ScriptSteps } from "../sim/scripting/script";
import { tile, type Tile } from "../sim/tile";
import { hideFromHealerSpawn } from "./healers";
import { HENKE_MAINSTACK } from "./henke";
import { NORTH_OF_TRAP, TRAIL } from "./tiles";

// any tile far enough north of the dispenser
const NORTH_OF_DISPENSER = tile(34, 40);
const WEST_LOGS = WAVES_ONE_TO_NINE.logSpawns[0];
const SOUTH_WEST_OF_LOGS = tile(WEST_LOGS.x - 2, WEST_LOGS.y - 2);
export const LURE = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 2);
/** Where the mid start drops food next to the trap, which wave 5 picks up again. */
export const PICKUP_FOOD_TILE = tile(44, 36);

/** The earliest stock click after calling for the healer, which has the food in the inventory at 2.4. */
export const PERFECT_STOCK_CLICK = 0.6;

export const STOCK_CLICK: SecondsParam = { kind: "seconds", label: "Stock click", default: PERFECT_STOCK_CLICK };

export interface MidStart {
  readonly stockClick: number;
  readonly mainstackFood: number;
}

/**
 * Plays the mid start, which runs up the middle of the arena while the collector lures the 6s healer. Stocks after
 * calling, drops food on the way to the logs, hiding from the 12s healer by them, and the Henke mainstack. Then drops
 * food next to the trap and bad food on the lure tile. Walks on to the next tile as the lure lands, and returns the
 * kind of the food next to the trap.
 */
export function* midStart(
  d: DefenderApi,
  { stockClick, mainstackFood }: MidStart,
  afterLure: () => Tile | null,
): ScriptSteps<Food> {
  yield* d.waitUntilTime(stockClick);
  yield* d.stock();
  yield* dropOnTheWayToLogs(d);
  yield* d.take(WEST_LOGS, "logs");
  yield* dropHenkeMainstack(d, mainstackFood);
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.waitUntilOn(PICKUP_FOOD_TILE);
  const food = d.call;
  // a tick before reaching the trap, so the food lands next to it
  yield* d.dropAndWalk(food, 1, LURE);
  yield* d.dropOnArrival(d.badFood, 1, afterLure);
  return food;
}

// each drop lands on the true tile it is clicked from, while running on
function* dropOnTheWayToLogs(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_OF_DISPENSER);
  // the path runs north to (34,37), then north-west
  yield* d.startWalking(SOUTH_WEST_OF_LOGS);
  yield* d.waitUntilOn(tile(34, 37));
  yield* d.dropCall(1);
  yield* d.waitUntilOn(tile(28, 43));
  yield* d.dropBad(1);
  yield* d.waitUntilOn(SOUTH_WEST_OF_LOGS);
  // a perfect stock arrives a tick early
  yield* hideFromHealerSpawn(d, 12.0);
}

function* dropHenkeMainstack(d: DefenderApi, food: number): ScriptSteps {
  yield* d.startWalking(TRAIL);
  yield* d.waitUntilOn(tile(34, 44));
  yield* d.dropBad(1);
  yield* d.waitUntilOn(HENKE_MAINSTACK);
  yield* d.dropCall(food, food);
}
