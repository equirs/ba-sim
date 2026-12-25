import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { EAST_SIDE_CANNON, fetchEggsForLeftovers } from "ba-sim/utils/cannon";
import { BAD_YOLO_END, badYolo, GOOD_YOLO_END, YOLO_LURE_SPOT } from "ba-sim/presets";
import { EAST_TRAP, TWO_EAST_OF_TRAP } from "ba-sim/tiles";

// beside the healer, where the lured healers stay by the east wall
const MOVE_UP = 23.4;
const BY_THE_HEALER = tile(45, 40);
// 1 west of the runner spawn, reached by the 30s runner's first move, so one going west starts a tick late
const TO_THE_BLOCK = 29.4;
const WEST_OF_RUNNER_SPAWN = tile(35, 47);
const BLOCKED = 32.4;
// north-east of the runners' way to the trap. From (43,39) on, a west third runner gets bumped off the multikill
const CLEAR_OF_RUNNERS = tile(44, 40);
// with the defender by the trap until the repair is done, when both bring the 36s down the cannon's east side
const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
const REPAIRED = 40.2;

function* lureTheThirtySix(c: CollectorApi): ScriptSteps {
  yield* c.walkTo(CLEAR_OF_RUNNERS);
  yield* c.walkTo(SOUTH_OF_TRAP);
  yield* c.waitUntilTime(REPAIRED);
  yield* c.walkTo(YOLO_LURE_SPOT);
}

/**
 * Lures the first healers to the east wall, like W5 Cape, then holds back a 30s runner that goes west by a tick. After a
 * good yolo they go back beside the healer. After a "bad" call they lure the 36s down the cannon's east side.
 */
export default collectorScript({
  id: "w5-yolo-coll",
  name: "Yolo coll",
  role: "collector",
  waves: [5],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(TWO_EAST_OF_TRAP);
    yield* c.waitUntilTime(MOVE_UP);
    yield* c.startWalking(BY_THE_HEALER);
    yield* c.waitUntilTime(TO_THE_BLOCK);
    yield* c.startWalking(WEST_OF_RUNNER_SPAWN);
    yield* c.waitUntilTime(BLOCKED);
    yield* badYolo(c) ? lureTheThirtySix(c) : c.walkTo(BY_THE_HEALER);
    // leaving sooner pulls the 36s off the healer player
    const end = waveTick(badYolo(c) ? BAD_YOLO_END : GOOD_YOLO_END);
    yield* c.waitUntil(() => c.game.tick >= end || c.game.healersKilled === c.game.healersTotal, Infinity);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});
