import { collectorScript, tile, type CollectorApi, type ScriptSteps } from "ba-sim";
import { waveTick } from "ba-sim/utils/basics";
import { EAST_SIDE_CANNON, fetchEggsForLeftovers } from "ba-sim/utils/cannon";
import { BAD_YOLO_END, badYolo, GOOD_YOLO_END, YOLO_LURE_SPOT } from "ba-sim/presets";
import { SOUTH_OF_TRAP, TWO_EAST_OF_TRAP } from "ba-sim/tiles";

// beside the healer, keeps lured healers by the east wall
const MOVE_UP = 23.4;
const BY_THE_HEALER = tile(45, 40);
// 1w of the runner spawn before the 30s runner's first move, delays it a tick if it's w
const TO_THE_BLOCK = 29.4;
const WEST_OF_RUNNER_SPAWN = tile(35, 47);
const BLOCKED = 32.4;

/**
 * Lure the first healers to the east wall like W5 Cape, then block the 30s runner for a tick if it's w.
 * Good yolo: go back beside the healer. Bad: lure the 36s down the east side of the cannon.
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
    // leaving sooner pulls the 36s off the healer
    const end = waveTick(badYolo(c) ? BAD_YOLO_END : GOOD_YOLO_END);
    yield* c.waitUntil(() => c.game.tick >= end || c.game.healersKilled === c.game.healersTotal, Infinity);
    yield* fetchEggsForLeftovers(c, EAST_SIDE_CANNON);
  },
});

// ne of the runners' path to trap. anywhere past (43,39) bumps a w 3rd runner out of the multi
const CLEAR_OF_RUNNERS = tile(44, 40);
const REPAIRED = 40.2;

function* lureTheThirtySix(c: CollectorApi): ScriptSteps {
  yield* c.walkTo(CLEAR_OF_RUNNERS);
  yield* c.walkTo(SOUTH_OF_TRAP);
  yield* c.waitUntilTime(REPAIRED);
  yield* c.walkTo(YOLO_LURE_SPOT);
}
