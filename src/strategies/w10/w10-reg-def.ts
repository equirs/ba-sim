import { defenderScript, tile, type DefenderApi, type ScriptSteps } from "ba-sim";
import { chebyshev, TICK } from "ba-sim/utils/basics";
import { shootDuringStall, WEST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { killLeftoverRunners, kiteAway, setUpAutoMulti, strandedRunners } from "ba-sim/utils/defender";
import { followsMe, targetsTile } from "ba-sim/utils/penance";
import { fortyEightOnMain, AUTO_MULTI_EAST, AUTO_MULTI_WEST } from "ba-sim/presets";
import { SOUTH_OF_TRAP, WEST_CANNON, WEST_LAUNCHER, WEST_OF_TRAP } from "ba-sim/tiles";
import { EAST_LOGS, RENDER_EDGE } from "ba-sim/tiles/w10";

// healers on you get stuck north of trap at (45,39)
const STEP_SOUTH = tile(SOUTH_OF_TRAP.x, SOUTH_OF_TRAP.y - 1);
// Get out of the 60s's los right after trap food if main doesn't have the 48s. Clicking straight west from y=32 paths
// through its los.
const ONTO_ROW_31 = tile(STEP_SOUTH.x, RENDER_EDGE.y);
const TRAP_FOOD = 5;
// multi is over by now
const LEFTOVERS_FROM = 66.0;

/**
 * Food nw of trap kills the first runner, an auto multi setup west of trap stacks the other 5. Once it
 * runs out they go to the food south of trap and die together at 63.0.
 * Keep healers stuck north of trap, then bring them along y=31 to the west cannon, out of the 60s's los. Shoot during
 * main's stall. If main calls "48 me", lure the 60s from y=32 and bring it too.
 */
export default defenderScript({
  id: "w10-reg-def",
  name: "Reg def",
  role: "defender",
  waves: [10],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* setUpAutoMulti(d, AUTO_MULTI_WEST);
    yield* d.dropOnArrival(2, AUTO_MULTI_EAST);
    yield* d.waitUntil(() => d.ticksToArrive() === 0);
    // stack must target the setup's west food first
    yield* d.waitUntil(() => d.game.runners.some((runner) => targetsTile(runner, AUTO_MULTI_WEST)));
    yield* d.dropAndWalk(1, SOUTH_OF_TRAP);
    // after the stack targets the setup's last food, before it searches again
    yield* d.waitUntilTime(50.4);
    // stay on y=32 for the 60s if main calls the 48s, otherwise y=31
    const onMain = fortyEightOnMain(d);
    yield* d.dropAndWalk(TRAP_FOOD, onMain ? STEP_SOUTH : ONTO_ROW_31);
    const lureTheSixty = onMain || (yield* holdRowThirtyOne(d));
    if (lureTheSixty) {
      yield* lureFromRowThirtyTwo(d);
    }
    // kill any runner that left the stack
    yield* killLeftoverRunners(d, { logs: EAST_LOGS, trapFood: WEST_OF_TRAP });
    // 60s is on main, so your healers walk straight into the player healer next to it
    yield* d.walkTo(WEST_CANNON);
    yield* d.send(d.clicks.openLauncher(WEST_LAUNCHER));
    yield* shootDuringStall(d, WEST_LAUNCHER);
    yield* shootLeftovers(d, WEST_SIDE_CANNON);
  },
});

const STEP_TO_THE_LURE = 59.4;
const FORTY_EIGHT = 6;
const CHASE_RANGE = 6;
// South of trap, out of the 60s's los but still rendering the stack. Kite a relured 48s here until the multi so it
// doesn't spray you.
const KITE_AREA = Array.from({ length: 13 * 10 }, (_, i) => tile(32 + (i % 13), 22 + Math.floor(i / 13)));
// leave any earlier and the stack unrenders before it dies at 63.0
const LEAVE_FOR_THE_RENDER_EDGE = 57.6;

/**
 * Stay out of the 60s's los until the multi so main can take it, then return false. Returns true if main calls "48 me"
 * late, before the 60s.
 * If a 48s relures on you, it comes up close instead of getting stuck north of trap. Kite it south of trap, bring it to
 * the cannon after the multi. Fine to lose the 42s then.
 */
function* holdRowThirtyOne(d: DefenderApi): ScriptSteps<boolean> {
  let headed = false;
  while (!multiOver(d)) {
    if (fortyEightOnMain(d) && d.time >= STEP_TO_THE_LURE - TICK / 2) {
      return true;
    }
    const fortyEight = d.game.healer(FORTY_EIGHT);
    const away = kiteAway(d, fortyEight, KITE_AREA);
    // if the 48s is stuck north of trap, you can go west
    const chased =
      fortyEight !== undefined &&
      !fortyEight.dying &&
      followsMe(d, fortyEight) &&
      chebyshev(fortyEight.position, d.me.position) <= CHASE_RANGE;
    if (away !== null) {
      d.note("kited the 48s");
      yield* d.startWalking(away);
    } else if (!headed && !chased && d.time >= LEAVE_FOR_THE_RENDER_EDGE - TICK / 2) {
      headed = true;
      yield* d.startWalking(RENDER_EDGE);
    } else {
      yield* d.wait();
    }
  }
  return false;
}

// stack only eats together while it's rendered
function multiOver(d: DefenderApi): boolean {
  return d.game.runners.every((runner) => runner.dying) || strandedRunners(d, LEFTOVERS_FROM);
}

// 1n of the render edge, in the 60s's los, use this if main has the 48s in the pocket
const RENDER_LURE = tile(RENDER_EDGE.x, RENDER_EDGE.y + 1);
const SIXTY_SECOND = 7;
// last spawn check worth waiting in los for
const LAST_LATE_LURE = 84.0;
const MOST_LURE_TICKS = 6;

// step into the 60s's los, then bring it and the others along y=32 to the cannon
function* lureFromRowThirtyTwo(d: DefenderApi): ScriptSteps {
  yield* d.waitUntilTime(LEAVE_FOR_THE_RENDER_EDGE);
  yield* d.startWalking(RENDER_LURE);
  yield* d.waitUntil(() => multiOver(d));
  yield* d.waitUntil(() => d.game.healersOut >= SIXTY_SECOND || d.time >= LAST_LATE_LURE);
  const lured = yield* d.waitUntil(() => sixtyOnMe(d), MOST_LURE_TICKS);
  if (!lured) {
    d.note("the 60s didn't follow");
  }
}

function sixtyOnMe(d: DefenderApi): boolean {
  const healer = d.game.healer(SIXTY_SECOND);
  return healer !== undefined && followsMe(d, healer);
}
