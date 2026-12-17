import type { Game } from "../../game";
import type { Runner } from "./runner";
import { CYCLE_LENGTH } from "./runner-timers";
import { killsRunner } from "./runner-actions";
import { runnerPath } from "./runner-movement";

/** How a runner reacts to food disappearing, by the cycle tick it happens on. */
export type Crash = "hard" | "soft" | "multi";

export interface PredictedEat {
  readonly cycleTick: number;
  readonly crash: Crash;
}

// from the comprehensive defender guide's crash tables, by cycle tick
const CRASH_TICKS: Record<"own" | "lowerId", { readonly multi: number; readonly soft: readonly number[] }> = {
  // a runner eating good food that doesn't kill it
  own: { multi: 3, soft: [7, 8, 9] },
  // the higher ID runners in a stack, when the lowest ID one eats their food
  lowerId: { multi: 4, soft: [7, 8, 9, 10] },
};

/**
 * Predicts the cycle tick a runner eats its target on if it walks straight there, and the crash the eat sets off. Food
 * that kills the runner at the trap gives the crash the rest of a stack on it sees. Bad food acts like a hard crash.
 */
export function predictEat(game: Game, runner: Runner): PredictedEat | null {
  const target = runner.target;
  if (target === null || runner.dying || !game.ground.contains(target)) {
    return null;
  }
  // a runner eats on the tick after it reaches the food
  const ticks = runnerPath(game, runner).length + 1;
  const cycleTick = ((runner.cycleTick - 1 + ticks) % CYCLE_LENGTH) + 1;
  if (!target.good) {
    return { cycleTick, crash: "hard" };
  }
  const { multi, soft } = CRASH_TICKS[killsRunner(game, target.tile) ? "lowerId" : "own"];
  const crash = cycleTick === multi ? "multi" : soft.includes(cycleTick) ? "soft" : "hard";
  return { cycleTick, crash };
}
