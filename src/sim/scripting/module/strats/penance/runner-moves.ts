import type { Direction, PlayerApi } from "../../core/api";

/** Returns the runner's free movements as the player saw them, which stay known once it's out of view. */
export function seenMoves(p: PlayerApi, runner: number): readonly Direction[] {
  return (p.game.runner(runner) ?? p.game.lastSeenRunner(runner)?.runner)?.freeMovements ?? [];
}

function firstTwo(p: PlayerApi, runner: number) {
  const [first, second] = seenMoves(p, runner);
  return { first, second };
}

/** Returns whether the runner's first two free movements were both west, e.g. a first runner the mainstack misses. */
export function wentWestTwice(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return first === "west" && second === "west";
}

/** Returns whether the runner's first two free movements were a west and a south, in either order. */
export function wentWestAndSouth(p: PlayerApi, runner: number): boolean {
  const { first, second } = firstTwo(p, runner);
  return (first === "west" && second === "south") || (first === "south" && second === "west");
}
