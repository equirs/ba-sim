import type { DefenderApi, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { DELAY_POST_MAINSTACK, EAST_TRAP, HENKE_MAINSTACK, NORTH_OF_TRAP, WEST_OF_HAMMER } from "../../tiles";
import { seenMoves, wentWestAndSouth, wentWestTwice } from "../penance/runner-moves";
import { drawOffTheTrapFood } from "./trap-crash";

// A defender's first call on the late east waves (W8 No X, W9 Standard): the mainstack, the west crash block, the
// Henke multikill and the trap held for the first deaths.

const MAINSTACK_FOOD = 5;
// north of the cannon, on the row where an ss s crash stops the second runner, until its roll west (as on wave 5)
const NORTH_OF_CANNON = tile(38, 36);
const WEST_ROLL_DONE = 27.6;
// the most ticks the defender holds the tile past the roll for the runner to reach it
const WEST_BLOCK_TICKS = 20;
// on the way to the trap, north of the third runner's path
const OFF_THIRD_RUNNER_PATH = tile(44, 38);
const BY_THE_TRAP = tile(46, 36);
// the step off the trap food that lets runners aligned on the Henke mainstack eat together
const ALIGNED_MULTIKILL = 30.0;
const TRAP_CHARGES = 2;
// the defender steps onto the trap food within a tick from this close
const STEP_ON_REACH = 2;
// the most a dying runner takes for its death to count
const DEATH_COUNT_TICKS = 10;

/**
 * Drops the Shir mainstack. With a first runner that went west twice, the last food goes west of the hammer spawn
 * instead, which draws the runner back to the mainstack. A first runner that went sw or ws gets the Henke mainstack
 * instead.
 *
 * @category Openings
 */
export function* dropMainstack(d: DefenderApi): ScriptSteps {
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

/**
 * On ss s, blocks the second runner's crash west from north of the cannon, so it stays in sight of the trap food. A
 * runner still walking west at the roll's end, e.g. after a late first kill, gets held until it walks into the defender
 * and loses a tick. With `spareThird`, a second runner that crashed elsewhere leaves the defender to walk on north of
 * the third runner's path, since bumping the third can crash the second again.
 *
 * @category Trap crashes
 */
export function* blockWestCrash(d: DefenderApi, { spareThird = false } = {}): ScriptSteps {
  const [first, second] = seenMoves(d, 1);
  const [secondRunner] = seenMoves(d, 2);
  if (first !== "south" || second !== "south" || secondRunner !== "south") {
    return;
  }
  yield* d.walkTo(NORTH_OF_CANNON);
  const at = d.me.position;
  // the runner walking west along the defender's row toward it, with no food to go to
  const coming = () => {
    const runner = d.game.runner(2);
    return (
      runner !== undefined &&
      !runner.dying &&
      runner.target === null &&
      runner.position.x > at.x &&
      Math.abs(runner.position.y - at.y) <= 1 &&
      runner.destination.x < runner.position.x
    );
  };
  const beside = () => coming() && chebyshev(d.game.runner(2)!.position, at) === 1;
  yield* d.waitUntilTime(WEST_ROLL_DONE);
  yield* d.waitUntil(() => !coming() || beside(), WEST_BLOCK_TICKS);
  if (beside()) {
    // the bump costs it the tick
    yield* d.wait();
  } else if (spareThird) {
    // the path along row 36 blocks the third runner's diagonal step onto the trap food's row
    yield* d.walkTo(OFF_THIRD_RUNNER_PATH);
  }
}

/**
 * On a Henke mainstack, holds the trap food until 30.0. The runners align there and would hard crash on the trap food,
 * so blocking it then stepping off lets them eat together for a multikill, sometimes of three.
 *
 * @category Trap and multikills
 */
export function* multikillAlignedRunners(d: DefenderApi): ScriptSteps {
  if (!wentWestAndSouth(d, 1)) {
    return;
  }
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntilTime(ALIGNED_MULTIKILL);
  d.note("held the trap food for aligned runners");
  yield* d.send(d.clicks.walk(BY_THE_TRAP));
}

/**
 * Waits by the trap, which helps the healers' spread, until the runners die, e.g. 2 for a multikill that needs both of
 * W8's reserve runners out, then holds the trap food and repairs. The defender steps on right behind the last runner as
 * it reaches the food, so none crashes on it, unless another runner comes with it. A runner crashed there anyway gets
 * drawn off with distraction food. Before the repair, drops all but `keptFood` of the call there, so runners still
 * come for it after a later step off lets one eat.
 *
 * @category Trap and multikills
 */
export function* holdTheTrap(d: DefenderApi, deaths: number, keptFood = Infinity): ScriptSteps {
  // a defender still on the way goes straight to the food once enough runners die
  yield* d.startWalking(BY_THE_TRAP);
  yield* d.waitUntil(() => firstDeaths(d) >= deaths || canStepOn(d, deaths), Infinity);
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntil(() => firstDeaths(d) >= deaths, DEATH_COUNT_TICKS);
  if (d.game.runners.some(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP))) {
    d.note("drew a runner off the trap food");
    yield* drawOffTheTrapFood(d);
  }
  if (Number.isFinite(keptFood)) {
    yield* dropAllBut(d, keptFood);
  }
  // a dead runner spends its charge as it leaves, a few ticks after it dies
  const leaving = () => d.game.runners.some(({ dying, position }) => dying && chebyshev(position, EAST_TRAP) <= 1);
  yield* d.waitUntil(() => !leaving(), DEATH_COUNT_TICKS);
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

/**
 * Drops all but the kept number of the call on the player's tile in one tick, once they hear it.
 *
 * @category Trap and multikills
 */
export function* dropAllBut(d: DefenderApi, kept: number): ScriptSteps {
  const call = yield* d.hearCall();
  const extra = d.me.count(call) - kept;
  if (extra > 0) {
    yield* d.drop(extra, call, extra);
  }
}

// The deaths before the first repair. The trap's spent charges show those out of the defender's view, e.g. from the logs.
function firstDeaths(d: DefenderApi): number {
  return Math.max(d.game.runnersKilled, TRAP_CHARGES - d.game.traps.east.charges);
}

// The deaths with the runners still dying at the trap, which spend their charges as they leave
function startedDying(d: DefenderApi): number {
  const dying = d.game.runners.filter((runner) => runner.dying && chebyshev(runner.position, EAST_TRAP) <= 1);
  return Math.max(d.game.runnersKilled, TRAP_CHARGES - d.game.traps.east.charges + dying.length);
}

// Returns whether the defender can step onto the trap food before the deaths count: once enough runners are dying, or
// as the last one steps onto it with no other runner coming with it. Runners step before players, so a step clicked now
// from beside the food lands behind it and blocks the rest. A crashed runner on the food may still walk off by itself.
function canStepOn(d: DefenderApi, deaths: number): boolean {
  const living = d.game.runners.filter(({ dying }) => !dying);
  if (living.some(({ position }) => sameTile(position, NORTH_OF_TRAP))) {
    return false;
  }
  const dying = startedDying(d);
  const coming = living.filter(
    ({ position, target }) =>
      chebyshev(position, NORTH_OF_TRAP) === 1 && target !== null && sameTile(target.tile, NORTH_OF_TRAP),
  );
  const beside = chebyshev(d.me.position, NORTH_OF_TRAP) <= STEP_ON_REACH;
  return dying >= deaths || (beside && dying === deaths - 1 && coming.length === 1);
}

/**
 * Returns whether runners are left with none dying from the time, once the multikill should be over, e.g. after the
 * trap food ran out.
 *
 * @category Trap and multikills
 */
export function strandedRunners(d: DefenderApi, from: number): boolean {
  return d.time >= from && d.game.runnersLeft > 0 && d.game.runners.every(({ dying }) => !dying);
}
