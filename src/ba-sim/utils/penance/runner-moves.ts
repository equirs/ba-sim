import type { Direction, PlayerApi, RunnerView } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { EAST_TRAP } from "../../tiles";

// how far from the trap teams drop food for a multikill, e.g. 2 east of it on W5 Yolo
const TRAP_FOOD_REACH = 2;

/** Returns whether the runner walks to food by the east trap, where the defender's food kills it. */
export function headsForTrapFood({ target }: RunnerView): boolean {
  return target !== null && chebyshev(target.tile, EAST_TRAP) <= TRAP_FOOD_REACH;
}

/**
 * Returns the runner's free movements as the player saw them, which stay known once it's out of view.
 *
 * @category Runners
 */
export function seenMoves(p: PlayerApi, runner: number): readonly Direction[] {
  return (p.game.runner(runner) ?? p.game.lastSeenRunner(runner)?.runner)?.freeMovements ?? [];
}

function firstTwo(p: PlayerApi, runner: number) {
  const [first, second] = seenMoves(p, runner);
  return { first, second };
}

/**
 * Returns whether the runner's first two free movements were both west, e.g. a first runner the mainstack misses.
 *
 * @category Runners
 */
export function wentWestTwice(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return first === "west" && second === "west";
}

/**
 * Returns whether the runner's first two free movements were a west and a south, in either order.
 *
 * @category Runners
 */
export function wentWestAndSouth(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return (first === "west" && second === "south") || (first === "south" && second === "west");
}
