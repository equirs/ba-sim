import { EAST_TRAP } from "../sim/arena-layout";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { DefenderScript, ScriptSteps } from "../sim/scripting/script";
import { tile } from "../sim/tile";
import { midStart, LURE, PERFECT_STOCK_CLICK } from "./mid-start";
import { hideFromHealerSpawn } from "./healers";
import { NORTH_WEST_OF_TRAP } from "./henke";
import { EAST_OF_TRAP } from "./tiles";

const NORTH_OF_LURE = tile(LURE.x, LURE.y + 2);
const NEXT_TO_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
// out of sight of the healer spawn
const HIDING_TILE = tile(42, 31);
const EAST_CANNON = tile(40, 33);
// the stock holds 9 of the call, all dropped before it changes
const MAINSTACK_FOOD = 3;

/**
 * The 57s wave 6 strat, which kills every runner by 57.0. It uses the mid start, then hides from the
 * healers that spawn at 36.0 and 42.0, so they lure onto teammates instead.
 *
 * Fails about 1 in 300 waves, when four of runners 2 to 6 go west.
 */
export function waveSixFiftySeven(stockClick = PERFECT_STOCK_CLICK): DefenderScript {
  return function* (d) {
    yield* midStart(d, { stockClick, mainstackFood: MAINSTACK_FOOD }, () => NORTH_OF_LURE);
    yield* d.dropCallOnArrival(1, () => NEXT_TO_TRAP);
    yield* d.dropCallOnArrival(1);
    yield* d.waitUntilTime(25.8);
    yield* d.startWalking(EAST_OF_TRAP);
    yield* d.dropCallOnArrival(1);
    yield* d.waitUntilTime(27.6);
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropCallOnArrival(1);
    yield* d.waitUntilTime(31.8);
    yield* d.startWalking(HIDING_TILE);
    yield* hideFromHealerSpawn(d, 36.0);
    yield* d.repair();
    d.note("repaired the trap");
    yield* d.waitUntilTime(40.8);
    yield* d.startWalking(HIDING_TILE);
    yield* hideFromHealerSpawn(d, 42.0);
    yield* restockTrapFood(d);
    yield* d.walkTo(EAST_CANNON);
  };
}

/** Drops the last runner's trap food north-west of the trap, or west of it for a west runner. */
function* restockTrapFood(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  if ((yield* d.firstMovementOf(6)) === "west") {
    yield* d.dropCallOnArrival(1, () => WEST_OF_TRAP);
    yield* d.dropCallOnArrival(3);
  } else {
    yield* d.dropCallOnArrival(4);
  }
  d.note("restocked the trap food");
}
