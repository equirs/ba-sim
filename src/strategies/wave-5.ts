import { EAST_TRAP, RUNNER_SPAWN } from "../sim/arena-layout";
import type { Food } from "../sim/items";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import { sameTile, tile } from "../sim/tile";
import { midStart, PERFECT_STOCK_CLICK, PICKUP_FOOD_TILE } from "./mid-start";
import { NORTH_WEST_OF_TRAP } from "./henke";
import { EAST_OF_TRAP, NORTH_OF_TRAP } from "./tiles";

const EMOTE_TILE = tile(EAST_TRAP.x, EAST_TRAP.y + 2);
// food under the defender while the runners wait, picked up before restocking the trap
const DECOY = tile(EAST_TRAP.x, EAST_TRAP.y + 4);
/** The last tile of a west movement, where a collector blocks the last runner so it stops a tile short. */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
// with 3, a fourth west runner finds the mainstack empty and eats the bad food next to it
const MAINSTACK_FOOD = 4;

/**
 * The advanced wave 5 strat, which kills every runner by 45.0. A runner has to die by 30.0 for the reserve
 * to spawn then. The defender stocks after calling, sets up on the way to the logs and the Henke mainstack, then
 * holds the trap food for a multikill at 42.0.
 */
export function capeWaveFive(stockClick = PERFECT_STOCK_CLICK): DefenderScript {
  return function* (d) {
    const pickupFood = yield* midStart(d, { stockClick, mainstackFood: MAINSTACK_FOOD }, () => EMOTE_TILE);
    yield* pickUpFood(d, pickupFood);
    const lastWentWest = yield* holdTrapFood(d);
    // a free movement ends by the cycle start, so a blocked west runner is a tile short by now
    yield* d.waitUntilTime(36.0);
    const lastUnblockedWest = lastWentWest && sameTile(d.runner(5)?.position ?? RUNNER_SPAWN, WEST_MOVEMENT_END);
    yield* d.waitUntilTime(42.0);
    yield* d.startWalking(EAST_OF_TRAP);
    if (lastUnblockedWest) {
      // the multikill breaks the trap's last charge, so a repair finishing after it charges the trap for the last runner
      yield* d.waitUntil(() => d.game.runners.list.some((runner) => runner.dying));
      yield* d.repair();
      d.note("repaired the trap");
    }
  };
}

/** Picks up the food next to the trap again from a tile away, during an emote. */
function* pickUpFood(d: DefenderApi, food: Food): ScriptSteps {
  yield* d.walkTo(EMOTE_TILE);
  yield* d.emote();
  yield* d.take(PICKUP_FOOD_TILE, food);
  d.note("picked up the food");
}

/**
 * Stands on trap food until 27.0, then on a decoy until 32.4, and restocks the trap food. A last west runner gets
 * food north-west of the trap first. Returns whether the last runner went west.
 */
function* holdTrapFood(d: DefenderApi): ScriptSteps<boolean> {
  yield* d.startWalking(NORTH_OF_TRAP);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(27.0);
  const decoy = d.call;
  yield* d.startWalking(DECOY);
  yield* d.dropCallOnArrival(1);
  yield* d.waitUntilTime(32.4);
  yield* d.take(DECOY, decoy);
  const lastWentWest = (yield* d.firstMovementOf(5)) === "west";
  if (lastWentWest) {
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropCallOnArrival(1);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropCallOnArrival(3);
  } else {
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropCallOnArrival(4);
  }
  d.note("restocked the trap food");
  return lastWentWest;
}
