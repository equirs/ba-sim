import type { DefenderApi, ScriptSteps } from "../../core/api";
import { tile } from "../../core/tile";
import { HAMMER_SPAWN, NORTH_WEST_OF_TRAP, WEST_LAUNCHER, WEST_OF_TRAP } from "../../tiles";

// south-west of the east cannon platform, out of the 6s healer's sight
const HIDE_FROM_THE_6S = tile(37, 29);
const LEAVE_HIDING = tile(37, 33);
const NORTH_OF_HAMMER = tile(HAMMER_SPAWN.x, HAMMER_SPAWN.y + 2);
const SOUTH_OF_CANNON_PLATFORM = tile(37, 29);

/**
 * The def's reds routine up until shooting. Hides from the 6s, drops 3 good 2n of hammer, 1 nw of trap,
 * then 1 w of trap. Runs to west cannon from the south side and opens the launcher interface.
 */
export function* earliesRedsUntilCannon(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(HIDE_FROM_THE_6S);
  yield* d.waitUntilTime(6.0);
  yield* d.startWalking(LEAVE_HIDING);
  yield* d.waitUntilTime(7.2);
  yield* d.startWalking(NORTH_OF_HAMMER);
  yield* d.dropOnArrival(3, NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, WEST_OF_TRAP);
  yield* d.dropOnArrival(1);
  yield* d.walkTo(SOUTH_OF_CANNON_PLATFORM);
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
}
