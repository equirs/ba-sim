import { collectorScript, tile } from "ba-sim";
import {
  BY_THE_FIGHTER_SPAWN,
  RUN_UP_WEST_START,
  SHIR_MAINSTACK,
  WEST_MOVEMENT_END,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

const TO_FIGHTER_CAVE = 3.0;
const TO_WEST_BLOCK = 7.8;
const TO_HEALER_SPREADS = 10.8;
// 4e of Shir ms, helps spread healers
const EAST_OF_SHIR_MAINSTACK = tile(SHIR_MAINSTACK.x + 4, SHIR_MAINSTACK.y);
// be west of the spawn by 26.4 to block the last runner for a tick
const TO_LAST_BLOCK = 25.2;
const TO_THIRTY_SECOND_LURE = 26.4;
const THIRTY_SECOND_LURE = tile(46, 41);

/**
 * Block first runner for 1t if it's w, then wait on the delay tile (4e of Shir ms) to help spread healers.
 * Block last runner for 1t, then lure the 30s healer.
 * When idle, the def plays the solo strat instead.
 */
export default collectorScript({
  id: "w4-standard-coll",
  name: "Standard coll",
  role: "collector",
  waves: [4],
  formats: ["DuoAtt"],
  params: { idle: { kind: "toggle", label: "Idle", default: false } },
  *run(c, { idle }) {
    c.keepCalling();
    if (idle) {
      return;
    }
    yield* c.startWalking(RUN_UP_WEST_START);
    yield* c.waitUntilTime(TO_FIGHTER_CAVE);
    yield* c.startWalking(BY_THE_FIGHTER_SPAWN);
    yield* c.waitUntilTime(TO_WEST_BLOCK);
    yield* c.startWalking(WEST_MOVEMENT_END);
    // only need to block if it's w
    if ((yield* c.firstMovementOf(1)) === "west") {
      yield* c.waitUntilTime(TO_HEALER_SPREADS);
      // path through Shir ms so the 12s healer comes from the east, not the north
      yield* c.walkTo(SHIR_MAINSTACK);
    }
    yield* c.startWalking(EAST_OF_SHIR_MAINSTACK);
    yield* c.waitUntilTime(TO_LAST_BLOCK);
    yield* c.startWalking(WEST_OF_RUNNER_SPAWN);
    yield* c.waitUntilTime(TO_THIRTY_SECOND_LURE);
    yield* c.startWalking(THIRTY_SECOND_LURE);
  },
});
