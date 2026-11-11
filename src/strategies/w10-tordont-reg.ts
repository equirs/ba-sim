import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import {
  healersOut,
  LOOP_EAST,
  LOOP_WEST,
  lureHealerSpawn,
  reserveFollows,
  shootDuringStall,
  stackInLoop,
  targetsTile,
} from "ba-sim/strats";
import { EAST_TRAP, WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
// keeps healers that target the defender stuck north of the trap, on (45, 39)
const STEP_SOUTH = tile(SOUTH_OF_TRAP.x, SOUTH_OF_TRAP.y - 1);
// the farthest west that still renders the stack on the trap food, straight west of the step, in sight of the healer spawn
const RENDER_EDGE = tile(STEP_SOUTH.x - 15, STEP_SOUTH.y);
const TRAP_FOOD = 5;
// the earliest the run west still keeps the stack rendered until it dies at 63.0
const LEAVE_FOR_THE_RENDER_EDGE = 57.6;
const SIXTY_SECOND = 7;
// the latest spawn check the defender waits in sight of
const LAST_LATE_LURE = 84.0;

/**
 * The Tordont reg 10 strat. Food north-west of the trap kills the first runner, and food in a loop west of the trap
 * stacks up the other five. Once the loop runs out they all walk to the food south of the trap and die together at
 * 63.0. Meanwhile the defender keeps the healers that target them north of the trap, then brings them and the 60s
 * healer to the west cannon, and shoots during the main's stall.
 */
export default defenderScript({
  id: "w10-tordont-reg",
  name: "Tordont reg",
  role: "defender",
  waves: [10],
  *run(d) {
    d.keepCalling();
    yield* stackInLoop(d, LOOP_WEST);
    yield* d.dropOnArrival(2, LOOP_EAST);
    yield* d.waitUntil(() => d.ticksToArrive() === 0);
    // the stack must head for the loop's west food first
    yield* d.waitUntil(() => d.game.runners.some((runner) => targetsTile(runner, LOOP_WEST)));
    yield* d.dropAndWalk(1, SOUTH_OF_TRAP);
    // after the stack heads for the last loop food, and before it searches again
    yield* d.waitUntilTime(50.4);
    yield* d.dropAndWalk(TRAP_FOOD, STEP_SOUTH);
    yield* d.waitUntilTime(LEAVE_FOR_THE_RENDER_EDGE);
    yield* d.startWalking(RENDER_EDGE);
    yield* lureHealerSpawn(d, 60.0);
    yield* waitForMultikill(d);
    // A 60s that spawns late lures from the spawn's sight. If a reserve follows the defender, the collector lures it
    // instead, since the defender would lose the reserve.
    yield* d.waitUntil(
      () => healersOut(d) >= SIXTY_SECOND || reserveFollows(d, "defender") || d.time >= LAST_LATE_LURE,
    );
    yield* d.walkTo(WEST_CANNON);
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(d, WEST_LAUNCHER);
  },
});

// the stack eats together on a search tick, which needs it rendered
function* waitForMultikill(d: DefenderApi): ScriptSteps {
  yield* d.waitUntil(() => d.game.runners.every((runner) => runner.dying));
}
