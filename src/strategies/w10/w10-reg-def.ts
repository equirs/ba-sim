import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { kiteAway, stackInLoop } from "ba-sim/utils/defender";
import { followsMe, targetsTile } from "ba-sim/utils/penance";
import { fortyEightOnMain, LOOP_EAST, LOOP_WEST } from "ba-sim/presets";
import { EAST_TRAP, WEST_CANNON, WEST_LAUNCHER } from "ba-sim/tiles";

const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
// keeps healers that target the defender stuck north of the trap, on (45, 39)
const STEP_SOUTH = tile(SOUTH_OF_TRAP.x, SOUTH_OF_TRAP.y - 1);
// the farthest west that still renders the stack on the trap food, out of the 60s's sight like the X presets
const RENDER_EDGE = tile(31, 31);
// Out of the 60s's sight right after the trap food, while the main has no 48s. A straight click west from y=32 would
// path along y=32 in the 60s's sight.
const ONTO_ROW_31 = tile(STEP_SOUTH.x, RENDER_EDGE.y);
// one south of the render edge, in the 60s's sight, for when the main keeps the 48s in the pocket
const RENDER_LURE = tile(RENDER_EDGE.x, RENDER_EDGE.y + 1);
const STEP_TO_THE_LURE = 59.4;
const SIXTY_SECOND = 7;
// the latest spawn check the defender waits in sight of
const LAST_LATE_LURE = 84.0;
const MOST_LURE_TICKS = 6;
const TRAP_FOOD = 5;
const FORTY_EIGHT = 6;
const CHASE_RANGE = 6;
// South of the trap, out of the 60s's sight and within the stack's render distance, where the defender keeps a relured
// 48s from spraying them until the multikill
const KITE_AREA = Array.from({ length: 13 * 10 }, (_, i) => tile(32 + (i % 13), 22 + Math.floor(i / 13)));
// the earliest the run west still keeps the stack rendered until it dies at 63.0
const LEAVE_FOR_THE_RENDER_EDGE = 57.6;

/**
 * The W10 Reg strat. Food north-west of the trap kills the first runner, and food in a loop west of the trap stacks up
 * the other five. Once the loop runs out they all walk to the food south of the trap and die together at 63.0.
 * Meanwhile the defender keeps the healers that target them north of the trap, then brings them along y=31 to the west
 * cannon, out of the 60s's sight, and shoots during the main's stall. When the main calls "48 me", the defender lures
 * the 60s from y=32 and brings it to the cannon too.
 */
export default defenderScript({
  id: "w10-reg-def",
  name: "Reg def",
  role: "defender",
  waves: [10],
  formats: ["DuoAtt"],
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
    // the defender stays on y=32 for the 60s when the main calls the 48s, else on y=31
    const onMain = fortyEightOnMain(d);
    yield* d.dropAndWalk(TRAP_FOOD, onMain ? STEP_SOUTH : ONTO_ROW_31);
    const lureTheSixty = onMain || (yield* holdRowThirtyOne(d));
    if (lureTheSixty) {
      yield* lureFromRowThirtyTwo(d);
    }
    // with the 60s on the main, followers walk straight into the healer player beside it
    yield* d.walkTo(WEST_CANNON);
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(d, WEST_LAUNCHER);
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});

/**
 * Keeps out of the 60s's sight until the multikill, for the main to take it, then returns false. Returns true on a late
 * "48 me" before the 60s's lure. A 48s relured onto the defender comes up close rather than stick north of the trap, so
 * the defender kites it south of the trap and brings it to the cannon after the multikill. Losing the 42s then is fine.
 */
function* holdRowThirtyOne(d: DefenderApi): ScriptSteps<boolean> {
  let headed = false;
  while (!multikilled(d)) {
    if (fortyEightOnMain(d) && d.time >= STEP_TO_THE_LURE - TICK / 2) {
      return true;
    }
    const fortyEight = d.game.healer(FORTY_EIGHT);
    const away = kiteAway(d, fortyEight, KITE_AREA);
    // a 48s stuck north of the trap lets the defender go on west
    const chased =
      fortyEight !== undefined &&
      !fortyEight.dying &&
      followsMe(d, fortyEight) &&
      chebyshev(fortyEight.position, d.me.position) <= CHASE_RANGE;
    if (away !== null) {
      d.note("kited the 48s");
      yield* d.send(d.clicks.walk(away));
    } else if (!headed && !chased && d.time >= LEAVE_FOR_THE_RENDER_EDGE - TICK / 2) {
      headed = true;
      yield* d.send(d.clicks.walk(RENDER_EDGE));
    } else {
      yield* d.wait();
    }
  }
  return false;
}

// steps into the 60s's sight, then brings it and the followers along y=32 to the cannon
function* lureFromRowThirtyTwo(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(LEAVE_FOR_THE_RENDER_EDGE);
  yield* d.send(d.clicks.walk(RENDER_LURE));
  yield* d.waitUntil(() => multikilled(d));
  yield* d.waitUntil(() => d.game.healersOut >= SIXTY_SECOND || d.time >= LAST_LATE_LURE);
  const lured = yield* d.waitUntil(() => sixtyOnMe(d), MOST_LURE_TICKS);
  if (!lured) {
    d.note("the 60s didn't follow");
  }
}

function sixtyOnMe(d: DefenderApi): boolean {
  const healer = d.game.healer(SIXTY_SECOND);
  return healer?.target?.kind === "player" && sameTile(healer.target.position, d.me.position);
}

// the stack eats together on a search tick, which needs it rendered
function multikilled(d: DefenderApi): boolean {
  return d.game.runners.every((runner) => runner.dying);
}
