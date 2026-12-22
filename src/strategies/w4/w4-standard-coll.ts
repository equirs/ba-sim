import { teammateScript, tile } from "ba-sim";
import { RUN_UP_WEST_START, SHIR_MAINSTACK, WEST_MOVEMENT_END, WEST_OF_RUNNER_SPAWN } from "ba-sim/tiles";

// from the user's recording
const TO_FIGHTER_CAVE = 3.0;
const BESIDE_FIGHTER_CAVE = tile(25, 46);
const TO_WEST_BLOCK = 7.8;
const TO_HEALER_SPREADS = 10.8;
// 4 east of Shir's mainstack, where the collector helps spread the healers (user)
const EAST_OF_SHIR_MAINSTACK = tile(SHIR_MAINSTACK.x + 4, SHIR_MAINSTACK.y);
// the last runner is blocked from going west for a tick by standing west of the spawn on 26.4 (user)
const TO_LAST_BLOCK = 25.2;
const TO_THIRTY_SECOND_LURE = 26.4;
const THIRTY_SECOND_LURE = tile(46, 41);

/**
 * Moves up out of the healer spawn's sight and blocks a west first runner for a tile, then waits 4 east of Shir's
 * mainstack (the delay tile) to help spread healers. Blocks the last runner west for a tick, then lures the 30s healer. Idle, it only
 * calls from the spawn, so the defender plays its solo strat.
 */
export default teammateScript({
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
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    yield* c.waitUntilTime(TO_FIGHTER_CAVE);
    yield* c.send(c.clicks.walk(BESIDE_FIGHTER_CAVE));
    yield* c.waitUntilTime(TO_WEST_BLOCK);
    yield* c.send(c.clicks.walk(WEST_MOVEMENT_END));
    // only a west first runner needs the block, so a south or east one sends the collector straight on (user)
    if ((yield* c.firstMovementOf(1)) === "west") {
      yield* c.waitUntilTime(TO_HEALER_SPREADS);
      // by way of Shir's mainstack, so the 12s healer lures onto the collector from the east rather than the north (user)
      yield* c.walkTo(SHIR_MAINSTACK);
    }
    yield* c.send(c.clicks.walk(EAST_OF_SHIR_MAINSTACK));
    yield* c.waitUntilTime(TO_LAST_BLOCK);
    yield* c.send(c.clicks.walk(WEST_OF_RUNNER_SPAWN));
    yield* c.waitUntilTime(TO_THIRTY_SECOND_LURE);
    yield* c.send(c.clicks.walk(THIRTY_SECOND_LURE));
  },
});
