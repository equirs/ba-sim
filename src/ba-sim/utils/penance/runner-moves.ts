import type { Direction, PlayerApi, RunnerView } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { EAST_TRAP } from "../../tiles";
import { runnerFood } from "./runner-food";

// how far from the trap teams drop food for a multikill, e.g. 2 tiles east of it on W5 Yolo
const TRAP_FOOD_REACH = 2;

/** Returns whether the runner seems to be walking to food by the east trap. */
export function headsForTrapFood(p: PlayerApi, runner: RunnerView): boolean {
  const food = runnerFood(p, runner);
  return food !== null && chebyshev(food, EAST_TRAP) <= TRAP_FOOD_REACH;
}

/**
 * Returns the runner's free movements that the player saw, even after it goes out of view.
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
 * Returns whether the runner's first two free movements were both west, e.g. a first runner that misses the mainstack.
 *
 * @category Runners
 */
export function wentWestTwice(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return first === "west" && second === "west";
}

/**
 * Returns whether the runner's first two free movements were west and south, in either order.
 *
 * @category Runners
 */
export function wentWestAndSouth(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return (first === "west" && second === "south") || (first === "south" && second === "west");
}
