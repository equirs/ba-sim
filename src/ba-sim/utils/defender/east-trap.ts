import type { DefenderApi, ScriptSteps } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import {
  DELAY_POST_MAINSTACK,
  EAST_TRAP,
  HENKE_MAINSTACK,
  NORTH_OF_CANNON,
  NORTH_OF_TRAP,
  WEST_OF_HAMMER,
} from "../../tiles";
import { seenMoves, wentWestAndSouth, wentWestTwice } from "../penance/runner-moves";
import { distractionTile, drawOffTheTrapFood } from "./trap-crash";
import { TRAP_CHARGES } from "../../mechanics";

// A defender's first call on the late east waves (W8 No X, W9 Standard): the mainstack, the west crash block, the
// Henke multikill and the trap held for the first deaths.

const MAINSTACK_FOOD = 5;
const WEST_ROLL_DONE = 27.6;
// the most ticks past the roll that the defender holds the tile for the runner to reach it
const WEST_BLOCK_TICKS = 20;
// on the way to the trap, north of the third runner's path
const OFF_THIRD_RUNNER_PATH = tile(44, 38);
const BY_THE_TRAP = tile(46, 36);
// when to step off the trap food so that runners aligned on the Henke mainstack eat together
const ALIGNED_MULTIKILL = 30.0;
// close enough for the defender to step onto the trap food within a tick
const STEP_ON_REACH = 2;
// the longest a dying runner takes for its death to count
const DEATH_COUNT_TICKS = 10;

/**
 * Drops the Shir mainstack, or the Henke mainstack if the first runner went sw or ws. If it went west twice, the last
 * food goes west of the hammer spawn to draw the runner back to the mainstack.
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
 * On ss s, stands north of the cannon to block the second runner's west crash, so it stays in sight of the trap food.
 * If the runner is still walking west at the end of its roll, e.g. after a late first kill, the defender holds until it
 * bumps into them and loses a tick. With `spareThird`, if the second runner crashed elsewhere, the defender walks on
 * north of the third runner's path. Bumping the third can crash the second again.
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
  // whether the runner is walking west toward the defender on their row, with no food to go to
  const coming = () => {
    const runner = d.game.runner(2);
    return (
      runner !== undefined &&
      !runner.dying &&
      runner.target === null &&
      runner.position.x > at.x &&
      Math.abs(runner.position.y - at.y) <= 1 &&
      runner.destination !== null &&
      runner.destination.x < runner.position.x
    );
  };
  const beside = () => coming() && chebyshev(d.game.runner(2)!.position, at) === 1;
  yield* d.waitUntilTime(WEST_ROLL_DONE);
  yield* d.waitUntil(() => !coming() || beside(), WEST_BLOCK_TICKS);
  if (beside()) {
    // the bump costs the runner this tick
    yield* d.wait();
  } else if (spareThird) {
    // walking along row 36 would block the third runner's diagonal step onto the trap food's row
    yield* d.walkTo(OFF_THIRD_RUNNER_PATH);
  }
}

/**
 * On a Henke mainstack, stands on the trap food until 30.0. The runners align on the mainstack and would hard crash on
 * the trap food. Blocking it and then stepping off lets them eat together for a multikill, sometimes of three.
 *
 * @category Trap and multikills
 */
export function* multikillAlignedRunners(d: DefenderApi): ScriptSteps {
  if (!wentWestAndSouth(d, 1)) {
    return;
  }
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntilTime(ALIGNED_MULTIKILL);
  d.note("stood on the trap food for aligned runners");
  yield* d.startWalking(BY_THE_TRAP);
}

/**
 * Waits by the trap, which helps the healers' spread, until enough runners die, then stands on the trap food and
 * repairs. For example, wait for 2 deaths for a multikill that needs both of W8's reserve runners out. The defender
 * steps on right behind the last runner as it reaches the food so that none crash on it, unless another runner comes
 * with it. If a runner crashes there anyway, distraction food draws it off. Before the repair, drops all but `keptFood`
 * of the call there, so runners still come for it after a later step off lets one eat.
 *
 * @category Trap and multikills
 */
export function* holdTheTrap(d: DefenderApi, deaths: number, keptFood = Infinity): ScriptSteps {
  // go straight to the food if enough runners die on the way
  yield* d.startWalking(BY_THE_TRAP);
  yield* d.waitUntil(() => firstDeaths(d) >= deaths || canStepOn(d, deaths), Infinity);
  yield* d.walkTo(NORTH_OF_TRAP);
  yield* d.waitUntil(() => firstDeaths(d) >= deaths, DEATH_COUNT_TICKS);
  if (d.game.runners.some(({ dying, position }) => !dying && sameTile(position, NORTH_OF_TRAP))) {
    d.note("drew a runner off the trap food");
    yield* drawOffTheTrapFood(d, distractionTile(d));
  }
  if (Number.isFinite(keptFood)) {
    yield* dropAllBut(d, keptFood);
  }
  // a dead runner uses up its charge as it leaves, a few ticks after it dies
  const leaving = () => d.game.runners.some(({ dying, position }) => dying && chebyshev(position, EAST_TRAP) <= 1);
  yield* d.waitUntil(() => !leaving(), DEATH_COUNT_TICKS);
  if (d.game.traps.east.needsRepair) {
    yield* d.repair("east");
  }
}

/**
 * Drops all but the kept number of the called food on the player's tile in one tick, once they hear the call.
 *
 * @category Trap and multikills
 */
export function* dropAllBut(d: DefenderApi, kept: number): ScriptSteps {
  const call = yield* d.hearCall();
  const extra = d.me.count(call) - kept;
  if (extra > 0) {
    yield* d.drop(extra, call);
  }
}

// The deaths before the first repair. The trap's spent charges reveal deaths out of the defender's view, e.g. while at
// the logs.
function firstDeaths(d: DefenderApi): number {
  return Math.max(d.game.runnersKilled, TRAP_CHARGES - d.game.traps.east.charges);
}

// the deaths plus the runners still dying at the trap, which use up their charges as they leave
function startedDying(d: DefenderApi): number {
  const dying = d.game.runners.filter((runner) => runner.dying && chebyshev(runner.position, EAST_TRAP) <= 1);
  return Math.max(d.game.runnersKilled, TRAP_CHARGES - d.game.traps.east.charges + dying.length);
}

// Returns whether the defender can step onto the trap food before the deaths count. That's once enough runners are
// dying, or as the last one steps onto it with no other runner coming. Runners move before players, so a step clicked
// from beside the food lands behind that runner and blocks the rest. A crashed runner on the food may still walk off by
// itself.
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
 * Returns whether runners are left with none dying, at or after the given time. By then, the multikill should be over,
 * e.g. after the trap food ran out.
 *
 * @category Trap and multikills
 */
export function strandedRunners(d: DefenderApi, from: number): boolean {
  return d.time >= from && d.game.runnersLeft > 0 && d.game.runners.every(({ dying }) => !dying);
}
