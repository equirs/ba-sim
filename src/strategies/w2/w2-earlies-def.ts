import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { waitForChattedEgg } from "ba-sim/utils/calls";
import { fireWhenReady } from "ba-sim/utils/cannon";
import { killLeftoverRunners } from "ba-sim/utils/defender";
import { earliesRedsUntilCannon } from "ba-sim/presets";
import {
  EAST_TRAP,
  NORTH_WEST_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
  WEST_LAUNCHER,
  WEST_OF_RUNNER_SPAWN,
  WEST_OF_TRAP,
} from "ba-sim/tiles";

// Method depends on egg call, see below
export default defenderScript({
  id: "w2-earlies-def",
  name: "Earlies def",
  role: "defender",
  waves: [2],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* d.stock();
    const methods = { "red-egg": reds, "green-egg": greens, "blue-egg": blues };
    yield* methods[yield* waitForChattedEgg(d)](d);
  },
});

// shared reds util, shoot at 30.0
function* reds(d: DefenderApi): ScriptSteps {
  yield* earliesRedsUntilCannon(d);
  yield* d.waitUntilTime(30.0);
  yield* d.send(d.clicks.fire("red", "runner"));
}

// waypoint from blocking runner to west cannon, avoids 18s healer spawn los
const WEST_CANNON_APPROACH = tile(26, 37);

// center trap food, trail and Shir ms. block 12s runner w, shoot 24s runner as soon as a green is
// ready and again at 30.0, with the collector
function* greens(d: DefenderApi): ScriptSteps {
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
  // a runner a healer healed can outlive the greens
  yield* killLeftoverRunners(d);
}

const EAST_OF_SHIR_MAINSTACK = tile(SHIR_MAINSTACK.x + 1, SHIR_MAINSTACK.y);
// 2 south of the just dropped trap food, in case runners crash
const CRASH_BLOCK = tile(44, 32);

// first drop 1e of Shir ms, step off to soft crash, then trap food and crash block
function* blues(d: DefenderApi): ScriptSteps {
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
