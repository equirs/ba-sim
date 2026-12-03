import {
  chebyshev,
  defenderScript,
  sameTile,
  tile,
  type DefenderApi,
  type ItemKind,
  type RunnerView,
  type ScriptSteps,
  type Tile,
} from "ba-sim";
import {
  drawOffTheTrapFood,
  killLeftoverRunners,
  relureEastOfCannon,
  seenMoves,
  shootHealers,
  stopWhen,
  wentWestAndSouth,
  wentWestTwice,
  type EastRelure,
} from "ba-sim/strats";
import {
  DELAY_POST_MAINSTACK,
  EAST_LAUNCHER,
  EAST_LOGS,
  EAST_TRAP,
  HENKE_MAINSTACK,
  NORTH_OF_TRAP,
  SHIR_MAINSTACK,
  TRAIL,
  WEST_OF_HAMMER,
} from "ba-sim/tiles";

// from the user's recording
const TOWARD_DISPENSER = tile(33, 16);
// bad food south of the trap, as in scripts that don't lure the 6s (user)
const SAFETY_FOOD = tile(43, 29);
const TO_TRAP = 12.0;
const TRAP_FOOD = 4;
const MAINSTACK_FOOD = 5;
const TO_LOGS = 19.8;
// north of the cannon, on the row where an ss s crash stops the second runner, until its roll west (user, as on wave 5)
const NORTH_OF_CANNON = tile(38, 36);
const WEST_ROLL_DONE = 27.6;
const BY_THE_TRAP = tile(46, 36);
// the step off the trap food that lets runners aligned on the Henke mainstack eat together (user)
const ALIGNED_MULTIKILL = 30.0;
// the most a dying runner takes for its death to count
const DEATH_COUNT_TICKS = 10;
// wave 8's runners beyond the 5 out at once
const RESERVE_RUNNERS = 2;
const RESTOCK = 34.2;
const FOODS: readonly ItemKind[] = ["crackers", "tofu", "worms"];
// the triangle can skip its last tile when the trap needs the food (user)
const FEWEST_TRIANGLE_FOODS = 3;
// the triangle starts on moving off the trap at the first of these times (user: runners die 73.8 from 42.0)
const LEAVE_TRAP_TIMES = [42.0, 48.0];
// how far south of the trap a crashed runner still goes back for its food
const CRASH_REACH = 6;
// how far from the trap food a runner off tick from those beside it can still reach the trap during the triangle
const COMING_REACH = 8;
// the Hendi triangle's single good foods, which slow the runners into an automatic multikill (user: all four)
const TRIANGLE = [tile(41, 39), tile(44, 41), tile(46, 38), tile(42, 38)];
// East of the trap, where the defender waits for the 30s and 36s and loses healers it doesn't need (user)
const RELURE_WAIT = tile(47, 34);
// Pulls the 30s and 36s, which the reds after the code need, east of the cannon. The 60s mustn't see the defender (user).
const RELURE: EastRelure = { important: () => [5, 6], pullFrom: 55.8, lastHealer: 7, healersAtOnce: 5 };
const FIRE_FROM = 61.2;
// the multikill is over by then (user: runners die 73.8)
const LEFTOVERS_FROM = 75.0;

/**
 * Wave 8 No X. Stocks after calling, drops safety food south of the trap, then trap food, bad food on the trail and a
 * Shir mainstack, takes logs and waits by the trap until 2 runners die. Then repairs, restocks the trap and leaves it
 * at 42.0 for the Hendi triangle, lures the 30s and 36s east of the cannon, and shoots reds from the east cannon.
 */
export default defenderScript({
  id: "w8-no-x-def",
  name: "W8 No X def",
  role: "defender",
  waves: [8],
  *run(d) {
    d.keepCalling();
    // the quick start's first tick has no call to make, so the defender steps toward the dispenser first
    yield* d.send(d.clicks.walk(TOWARD_DISPENSER));
    yield* d.stock();
    yield* d.send(d.clicks.walk(SAFETY_FOOD));
    yield* d.waitUntilOn(SAFETY_FOOD);
    yield* d.drop(1, d.badFood);
    yield* d.waitUntilTime(TO_TRAP);
    yield* d.startWalking(NORTH_OF_TRAP);
    yield* d.dropOnArrival(TRAP_FOOD, SHIR_MAINSTACK);
    yield* d.waitUntilOn(TRAIL);
    yield* d.dropAndWalk(1, SHIR_MAINSTACK, d.badFood);
    yield* dropMainstack(d);
    yield* d.waitUntilTime(TO_LOGS);
    yield* d.take(EAST_LOGS, "logs");
    yield* blockWestCrash(d);
    yield* multikillAlignedRunners(d);
    yield* holdTheTrap(d);
    yield* d.waitUntilTime(RESTOCK);
    const triangleFoods = yield* restockTheTrap(d);
    const leave = yield* leaveTheTrap(d);
    // a late triangle skips its last tile, or the runners die after 78.0 (user)
    const late = leave > LEAVE_TRAP_TIMES[0]!;
    yield* triangle(d, TRIANGLE.slice(0, late ? Math.min(triangleFoods, FEWEST_TRIANGLE_FOODS) : triangleFoods));
    yield* relureEastOfCannon(d, RELURE);
    yield* d.send(d.clicks.openLauncher(EAST_LAUNCHER));
    yield* d.waitUntilTime(FIRE_FROM);
    if (yield* stopWhen(() => stranded(d), shootHealers(d, EAST_LAUNCHER))) {
      d.note("fed leftover runners");
      yield* killLeftoverRunners(d);
      yield* shootHealers(d, EAST_LAUNCHER);
    }
  },
});

/**
 * Waits by the trap, which helps the healers' spread, until 2 runners die, since the multikill needs both reserve runners
 * out, then holds the trap food and repairs (user). The defender steps on right behind the second runner as it reaches
 * the food, so none crashes on it, unless another runner comes with it. A runner crashed there anyway gets drawn off with distraction food.
 */
function* holdTheTrap(d: DefenderApi): ScriptSteps {
  yield* d.walkTo(BY_THE_TRAP);
  const arrives = secondArrivesAlone(d);
  yield* d.waitUntil(() => arrives() || d.game.runnersKilled >= RESERVE_RUNNERS, Infinity);
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntil(() => d.game.runnersKilled >= RESERVE_RUNNERS, DEATH_COUNT_TICKS);
  if (d.game.runners.some(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP))) {
    d.note("drew a runner off the trap food");
    yield* drawOffTheTrapFood(d);
  }
  // a dead runner spends its charge as it leaves, a few ticks after it dies
  const leaving = () => d.game.runners.some(({ dying, position }) => dying && chebyshev(position, EAST_TRAP) <= 1);
  yield* d.waitUntil(() => !leaving(), DEATH_COUNT_TICKS);
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

// Returns whether the second runner to die steps onto the trap food next tick, with no other runner coming with it.
// Runners step before players, so a step clicked now lands behind it and blocks the rest (user). Deaths count those
// before the first check and the runners seen starting to die since, since a dying runner stays listed after its death
// counts.
function secondArrivesAlone(d: DefenderApi): () => boolean {
  const before = d.game.runnersKilled;
  const dyingBefore = new Set(d.game.runners.filter(({ dying }) => dying).map(({ id }) => id));
  const seenDying = new Set<number>();
  return () => {
    d.game.runners.filter(({ id, dying }) => dying && !dyingBefore.has(id)).forEach(({ id }) => seenDying.add(id));
    const living = d.game.runners.filter(({ dying }) => !dying);
    const onTheFood = living.some(({ position }) => sameTile(position, NORTH_OF_TRAP));
    const coming = living.filter(
      ({ position, target }) =>
        chebyshev(position, NORTH_OF_TRAP) === 1 && target !== null && sameTile(target.tile, NORTH_OF_TRAP),
    );
    return before + seenDying.size === RESERVE_RUNNERS - 1 && !onTheFood && coming.length === 1;
  };
}

// Returns whether a runner coming to the trap searches on other ticks than those beside the trap food, so it can eat the
// trap food alone during the triangle (user, seed 480)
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
 * Waits for the first leave time, or the second when a runner crashed south of the trap or one off tick comes then. That runner would go back
 * for the trap food instead of the triangle and spend a charge the slow multi needs (user). Returns the time it left.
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
 * more (user). Returns how many triangle foods are left.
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

/**
 * On a Henke mainstack, holds the trap food until 30.0. The runners align there and would hard crash on the trap food,
 * so blocking it then stepping off lets them eat together for a multikill, sometimes of three (user).
 */
function* multikillAlignedRunners(d: DefenderApi): ScriptSteps {
  if (!wentWestAndSouth(d, 1)) {
    return;
  }
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntilTime(ALIGNED_MULTIKILL);
  d.note("held the trap food for aligned runners");
  yield* d.send(d.clicks.walk(BY_THE_TRAP));
}

// On ss s, blocks the second runner's crash west from north of the cannon, so it stays in sight of the trap food (user)
function* blockWestCrash(d: DefenderApi): ScriptSteps {
  const [first, second] = seenMoves(d, 1);
  const [secondRunner] = seenMoves(d, 2);
  if (first === "south" && second === "south" && secondRunner === "south") {
    yield* d.walkTo(NORTH_OF_CANNON);
    yield* d.waitUntilTime(WEST_ROLL_DONE);
  }
}

// whether runners are left with none dying once the multikill should be over, e.g. after the trap food ran out
function stranded(d: DefenderApi): boolean {
  return d.time >= LEFTOVERS_FROM && d.game.runnersLeft > 0 && d.game.runners.every(({ dying }) => !dying);
}

// Drops the Shir mainstack, or with a first runner that went west twice one food short of it, and the last west of the hammer
// spawn, which draws the runner back to the mainstack (as in the W5 to W7 defenders)
function* dropMainstack(d: DefenderApi): ScriptSteps {
  // a first runner that went sw or ws gets the Henke mainstack instead (user)
  if (wentWestAndSouth(d, 1)) {
    yield* d.startWalking(HENKE_MAINSTACK);
  }
  if (!wentWestTwice(d, 1)) {
    yield* d.dropOnArrival(MAINSTACK_FOOD, DELAY_POST_MAINSTACK);
    return;
  }
  yield* d.dropOnArrival(MAINSTACK_FOOD - 1, WEST_OF_HAMMER);
  yield* d.dropOnArrival(1);
  d.note("recovered a ww first runner");
}

// drops a single good food on each of the triangle's tiles, then heads south of the trap to relure
function* triangle(d: DefenderApi, tiles: readonly Tile[]): ScriptSteps {
  const [first = RELURE_WAIT, ...rest] = tiles;
  yield* d.startWalking(first);
  for (const next of tiles.length === 0 ? [] : [...rest, RELURE_WAIT]) {
    yield* d.dropOnArrival(1, next);
  }
}
