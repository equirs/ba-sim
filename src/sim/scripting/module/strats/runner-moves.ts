import type { PlayerApi } from "../core/api";

function firstTwo(p: PlayerApi, runner: number) {
  const [first, second] = p.game.runner(runner)?.freeMovements ?? [];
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
