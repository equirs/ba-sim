import type { DefenderApi, ScriptSteps, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { EAST_TRAP, HAMMER_SPAWN, NORTH_WEST_OF_TRAP, WEST_LAUNCHER } from "../../tiles";

// along the west of the east platform, out of the 6s healer's sight
const HIDE_FROM_THE_6S = tile(37, 29);
const LEAVE_HIDING = tile(37, 33);
const NORTH_OF_HAMMER = tile(HAMMER_SPAWN.x, HAMMER_SPAWN.y + 2);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);

/**
 * Plays the Earlies defender's red call up to the shots. Hides from the 6s and drops good trap food 3 - 1 - 1 from
 * north of the hammer. Then opens the west launcher from the tile south of the east cannon platform.
 */
export function* earliesToWestCannon(d: DefenderApi, openFrom: Tile): ScriptSteps {
  yield* d.startWalking(HIDE_FROM_THE_6S);
  yield* d.waitUntilTime(6.0);
  yield* d.startWalking(LEAVE_HIDING);
  yield* d.waitUntilTime(7.2);
  yield* d.startWalking(NORTH_OF_HAMMER);
  yield* d.dropOnArrival(3, NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, WEST_OF_TRAP);
  yield* d.dropOnArrival(1);
  yield* d.walkTo(openFrom);
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
}
