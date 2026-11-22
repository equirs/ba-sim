import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { fireWhenReady, waitForChattedEgg } from "ba-sim/strats";
import {
  EAST_TRAP,
  HAMMER_SPAWN,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
  WEST_LAUNCHER,
  WEST_OF_RUNNER_SPAWN,
} from "ba-sim/tiles";

// along the west of the east platform, out of the 6s healer's sight
const HIDE_FROM_THE_6S = tile(37, 29);
const LEAVE_HIDING = tile(37, 33);
const NORTH_OF_HAMMER = tile(HAMMER_SPAWN.x, HAMMER_SPAWN.y + 2);
const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
const SOUTH_OF_CANNON_PLATFORM = tile(37, 29);
const EAST_OF_SHIR_MAINSTACK = tile(SHIR_MAINSTACK.x + 1, SHIR_MAINSTACK.y);
// 2 south of the trap food, in the way of runners crashing north
const CRASH_BLOCK = tile(44, 32);
// on the way to the west cannon from the runner spawn
const WEST_CANNON_APPROACH = tile(26, 37);

// good food only, then to the west cannon to shoot a runner with the collector at 30.0
function* westCannonRed(d: DefenderApi): ScriptSteps {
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
  yield* d.waitUntilTime(30.0);
  yield* d.send(d.clicks.fire("red", "runner"));
}

// skips trap food for a mainstack the collector's blue double kills on
function* blueMainstack(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(EAST_TRAP);
  yield* d.waitUntilTime(6.0);
  yield* d.startWalking(EAST_OF_SHIR_MAINSTACK);
  yield* d.dropOnArrival(3);
  // stepping off soft crashes the runner
  yield* d.waitUntilTime(13.8);
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(2, WEST_OF_TRAP);
  yield* d.dropOnArrival(1, CRASH_BLOCK);
}

// trap food, a trail and Shir's mainstack, blocks the 12s runner west, then shoots the 24s runner as soon as a green is
// ready and again at 30.0, with the collector
function* westCannonGreen(d: DefenderApi): ScriptSteps {
  yield* d.startWalking(EAST_TRAP);
  yield* d.waitUntilTime(7.8);
  yield* d.dropAndWalk(3, SHIR_MAINSTACK);
  yield* d.waitUntilOn(TRAIL);
  yield* d.drop(1, d.badFood);
  yield* d.dropOnArrival(3, WEST_OF_RUNNER_SPAWN);
  // a tick there stops the 12s runner's west movement
  yield* d.waitUntilTime(14.4);
  yield* d.walkTo(WEST_CANNON_APPROACH);
  yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
  yield* d.waitUntilTime(24.0);
  yield* d.waitUntil(() => d.game.eggsLoaded("green") > 0);
  yield* fireWhenReady(d, "green", "runner");
  yield* d.waitUntil(() => d.time >= 30.0 && d.me.idle);
  yield* fireWhenReady(d, "green", "runner");
}

/**
 * Red hides from the 6s healer, drops good food 2 north of the hammer and by the trap, then shoots a runner from the
 * west cannon at 30.0. Blue drops a mainstack 1 east of Shir's, stands on it until 13.8, then drops trap food and
 * blocks crashing runners. Green drops trap food and Shir's mainstack, blocks the 12s runner, then shoots greens from
 * the west cannon.
 */
export default defenderScript({
  id: "w2-earlies-def",
  name: "W2 earlies def",
  role: "defender",
  waves: [2],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    const methods = { "red-egg": westCannonRed, "green-egg": westCannonGreen, "blue-egg": blueMainstack };
    yield* methods[yield* waitForChattedEgg(d)](d);
  },
});
