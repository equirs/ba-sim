import { defenderScript, tile, type DefenderApi, type RunnerView, type ScriptSteps } from "ba-sim";
import { chebyshev, stopWhen } from "ba-sim/utils/basics";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import {
  blockWestCrash,
  eastStartToMainstack,
  holdTheTrap,
  killLeftoverRunners,
  multikillAlignedRunners,
  relureApart,
  strandedRunners,
  type ApartRelure,
  hendiTriangle,
  TRIANGLE_FOODS,
} from "ba-sim/utils/defender";
import { EAST_LAUNCHER, EAST_LOGS, EAST_TRAP, NORTH_OF_TRAP } from "ba-sim/tiles";
import { isFood } from "ba-sim/mechanics";

const TO_LOGS = 19.8;
// runners past the first 5
const RESERVE_RUNNERS = 2;
const RESTOCK = 34.2;
// can skip the last triangle tile if the trap needs the food
const FEWEST_TRIANGLE_FOODS = 3;
// start the triangle at the first of these that works (runners die by 73.8 from 42.0)
const LEAVE_TRAP_TIMES = [42.0, 48.0];
// east of trap, wait here for the 30s and 36s and lose any others
const RELURE_WAIT = tile(47, 34);
// 30s and 36s need reds after the code, relure them east of cannon. don't let the 60s see you
const RELURE: ApartRelure = {
  important: [5, 6],
  shedUntil: 52.8,
  leaveBy: 55.8,
  arriveBy: 60.0,
  holdUntil: 66.0,
};
const FIRE_FROM = 61.2;
// multi is over by now (runners die by 73.8)
const LEFTOVERS_FROM = 75.0;

/**
 * Stock after calling. Drop safety food, trap food, bad trail and Shir ms, then logs, wait by trap until 2 runners die.
 * Repair, restock, leave at 42.0 for the Hendi triangle. Lure the 30s and 36s east of cannon on different tiles, shoot
 * reds.
 */
export default defenderScript({
  id: "w8-no-x-def",
  name: "No X def",
  role: "defender",
  waves: [8],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    yield* eastStartToMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* blockWestCrash(d);
    yield* multikillAlignedRunners(d);
    yield* holdTheTrap(d, RESERVE_RUNNERS);
    yield* d.waitUntilTime(RESTOCK);
    const triangleFoods = yield* restockTheTrap(d);
    const leave = yield* leaveTheTrap(d);
    // if the triangle is late, skip the last tile or runners die after 78.0
    const late = leave > LEAVE_TRAP_TIMES[0]!;
    yield* hendiTriangle(d, RELURE_WAIT, late ? Math.min(triangleFoods, FEWEST_TRIANGLE_FOODS) : triangleFoods);
    yield* relureApart(d, RELURE);
    yield* d.send(d.clicks.openLauncher(EAST_LAUNCHER));
    yield* d.waitUntilTime(FIRE_FROM);
    if (yield* stopWhen(() => strandedRunners(d, LEFTOVERS_FROM), shootReds(d))) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
      yield* shootReds(d);
    }
  },
});

function* shootReds(d: DefenderApi): ScriptSteps {
  yield* shootHealers(d, EAST_LAUNCHER);
  yield* shootLeftovers(d, EAST_SIDE_CANNON);
}

/**
 * Drop enough trap food for every runner left, saving 4 of the call for the triangle (3 if the trap needs more).
 * Returns how many are left for the triangle.
 */
function* restockTheTrap(d: DefenderApi): ScriptSteps<number> {
  const call = yield* d.hearCall();
  // only good food is dropped here, so first call food still counts
  const onTheTrap = d.game.groundAt(NORTH_OF_TRAP).filter(({ kind }) => isFood(kind)).length;
  const needed = d.game.runnersTotal - d.game.runnersKilled - onTheTrap;
  const held = d.me.count(call);
  const drop = Math.max(0, Math.min(needed, held - FEWEST_TRIANGLE_FOODS));
  if (drop > 0) {
    yield* d.drop(drop, call);
  }
  return Math.min(TRIANGLE_FOODS, held - drop);
}

// a crashed runner this far south of trap still goes back for trap food
const CRASH_REACH = 6;

/**
 * Leave at the first time, or the second if a runner crashed south of trap or one off tick is coming. It would go for
 * trap food instead of the triangle and waste a charge. Returns when you left.
 */
function* leaveTheTrap(d: DefenderApi): ScriptSteps<number> {
  const [first, ...later] = LEAVE_TRAP_TIMES.filter((time) => time >= d.time);
  if (first === undefined) {
    return d.time;
  }
  yield* d.waitUntilTime(first);
  const living = d.game.runners.filter(({ dying }) => !dying);
  const crashed = living.some(
    ({ position }) => position.y < EAST_TRAP.y && chebyshev(position, EAST_TRAP) <= CRASH_REACH,
  );
  if ((!crashed && !offTick(living)) || later.length === 0) {
    return first;
  }
  d.note(crashed ? "waited for a runner crashed south of the trap" : "waited for an off-tick runner");
  yield* d.waitUntilTime(later[0]!);
  return later[0]!;
}

// an off tick runner this close can still reach the trap during the triangle
const COMING_REACH = 8;

// whether a runner coming to trap is off tick from the others, so it could eat trap food alone during the triangle
function offTick(living: readonly RunnerView[]): boolean {
  const beside = living.filter(({ position }) => chebyshev(position, NORTH_OF_TRAP) <= 1);
  return living.some(
    (runner) =>
      chebyshev(runner.position, NORTH_OF_TRAP) > 1 &&
      chebyshev(runner.position, NORTH_OF_TRAP) <= COMING_REACH &&
      beside.length > 0 &&
      !beside.some((other) => sameHuntTimer(runner, other)),
  );
}

function sameHuntTimer(a: RunnerView, b: RunnerView): boolean {
  return a.hunting === b.hunting && a.huntTimer === b.huntTimer;
}
