import {
  defenderScript,
  tile,
  type DefenderApi,
  type ItemKind,
  type RunnerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import { chebyshev, stopWhen } from "ba-sim/utils/basics";
import { shootHealers, EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import {
  blockWestCrash,
  dropMainstack,
  holdTheTrap,
  killLeftoverRunners,
  multikillAlignedRunners,
  relureApart,
  strandedRunners,
  type ApartRelure,
} from "ba-sim/utils/defender";
import { EAST_LAUNCHER, EAST_LOGS, EAST_TRAP, NORTH_OF_TRAP, SHIR_MAINSTACK, TRAIL } from "ba-sim/tiles";

const TOWARD_DISPENSER = tile(33, 16);
// bad food south of the trap, as in scripts that don't lure the 6s
const SAFETY_FOOD = tile(43, 29);
const TO_TRAP = 12.0;
const TRAP_FOOD = 4;
const TO_LOGS = 19.8;
// wave 8's runners beyond the 5 out at once
const RESERVE_RUNNERS = 2;
const RESTOCK = 34.2;
const FOODS: readonly ItemKind[] = ["crackers", "tofu", "worms"];
// the triangle can skip its last tile when the trap needs the food
const FEWEST_TRIANGLE_FOODS = 3;
// the triangle starts on moving off the trap at the first of these times (runners die by 73.8 from 42.0)
const LEAVE_TRAP_TIMES = [42.0, 48.0];
// how far south of the trap a crashed runner still goes back for its food
const CRASH_REACH = 6;
// how far from the trap food a runner off tick from those beside it can still reach the trap during the triangle
const COMING_REACH = 8;
// the Hendi triangle's single good foods, which slow the runners into an automatic multikill (all four)
const TRIANGLE = [tile(41, 39), tile(44, 41), tile(46, 38), tile(42, 38)];
// East of the trap, where the defender waits for the 30s and 36s and loses healers it doesn't need
const RELURE_WAIT = tile(47, 34);
// Relures the 30s and 36s, which the reds after the code need, east of the cannon. The 60s mustn't see the defender.
const RELURE: ApartRelure = {
  important: [5, 6],
  shedUntil: 52.8,
  leaveBy: 55.8,
  arriveBy: 60.0,
  holdUntil: 66.0,
  lastHealer: 7,
  healersAtOnce: 5,
};
const FIRE_FROM = 61.2;
// the multikill is over by then (runners die by 73.8)
const LEFTOVERS_FROM = 75.0;

/**
 * Wave 8 No X. Stocks after calling, drops safety food south of the trap, then trap food, bad food on the trail and a
 * Shir mainstack, takes logs and waits by the trap until 2 runners die. Then repairs, restocks the trap and leaves it
 * at 42.0 for the Hendi triangle, lures the 30s and 36s east of the cannon on
 * different tiles, and shoots reds from the east cannon.
 */
export default defenderScript({
  id: "w8-no-x-def",
  name: "No X def",
  role: "defender",
  waves: [8],
  formats: ["DuoAtt"],
  *run(d) {
    d.keepCalling();
    // an insta's first tick has no call to make, so the defender steps toward the dispenser first
    yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
    yield* d.stock();
    yield* d.send(d.clicks.walk(SAFETY_FOOD));
    yield* d.waitUntilOn(SAFETY_FOOD);
    yield* d.drop(1, d.badFood);
    yield* d.waitUntilTime(TO_TRAP);
    yield* d.startWalking(NORTH_OF_TRAP);
    // a tick on the trap food, as most players take, so a ws s second runner reaches the Henke mainstack with the
    // defender rather than stopping short behind them and crashing the first
    yield* d.dropOnArrival(TRAP_FOOD);
    yield* d.startWalking(SHIR_MAINSTACK);
    yield* d.waitUntilOn(TRAIL);
    yield* d.dropAndWalk(1, SHIR_MAINSTACK, d.badFood);
    yield* dropMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* blockWestCrash(d);
    yield* multikillAlignedRunners(d);
    yield* holdTheTrap(d, RESERVE_RUNNERS);
    yield* d.waitUntilTime(RESTOCK);
    const triangleFoods = yield* restockTheTrap(d);
    const leave = yield* leaveTheTrap(d);
    // a late triangle skips its last tile, or the runners die after 78.0
    const late = leave > LEAVE_TRAP_TIMES[0]!;
    yield* triangle(d, TRIANGLE.slice(0, late ? Math.min(triangleFoods, FEWEST_TRIANGLE_FOODS) : triangleFoods));
    yield* relureApart(d, RELURE);
    yield* d.send(d.clicks.openLauncher(EAST_LAUNCHER));
    yield* d.waitUntilTime(FIRE_FROM);
    if (yield* stopWhen(() => strandedRunners(d, LEFTOVERS_FROM), shootHealers(d, EAST_LAUNCHER))) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
      yield* shootHealers(d, EAST_LAUNCHER);
    }
    yield* shootLeftovers(d, EAST_SIDE_CANNON);
  },
});

// Returns whether a runner coming to the trap searches on other ticks than those beside the trap food, so it can eat
// the trap food alone during the triangle
function offTick(living: readonly RunnerView[]): boolean {
  const beside = living.filter(({ position }) => chebyshev(position, NORTH_OF_TRAP) <= 1);
  const counts = new Set(beside.map(({ movementCount }) => movementCount));
  return living.some(
    ({ position, movementCount }) =>
      chebyshev(position, NORTH_OF_TRAP) > 1 &&
      chebyshev(position, NORTH_OF_TRAP) <= COMING_REACH &&
      counts.size > 0 &&
      !counts.has(movementCount),
  );
}

/**
 * Waits for the first leave time, or the second when a runner crashed south of the trap or one off tick comes then.
 * That runner would go back for the trap food instead of the triangle and spend a charge the slow multi needs. Returns
 * the time it left.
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

/**
 * Drops enough trap food to kill every runner left, keeping 4 of the call for the triangle, or 3 when the trap needs
 * more. Returns how many triangle foods are left.
 */
function* restockTheTrap(d: DefenderApi): ScriptSteps<number> {
  const call = yield* d.hearCall();
  // food stays good once dropped, so the first call's trap food still counts (the defender drops only good food there)
  const onTheTrap = d.game.groundAt(NORTH_OF_TRAP).filter(({ kind }) => FOODS.includes(kind)).length;
  const needed = d.game.runnersTotal - d.game.runnersKilled - onTheTrap;
  const held = d.me.count(call);
  const drop = Math.max(0, Math.min(needed, held - FEWEST_TRIANGLE_FOODS));
  if (drop > 0) {
    yield* d.drop(drop, call, drop);
  }
  return Math.min(TRIANGLE.length, held - drop);
}

// drops a single good food on each of the triangle's tiles, then heads south of the trap to relure
function* triangle(d: DefenderApi, tiles: readonly Tile[]): ScriptSteps {
  const [first = RELURE_WAIT, ...rest] = tiles;
  yield* d.startWalking(first);
  for (const next of tiles.length === 0 ? [] : [...rest, RELURE_WAIT]) {
    yield* d.dropOnArrival(1, next);
  }
}
