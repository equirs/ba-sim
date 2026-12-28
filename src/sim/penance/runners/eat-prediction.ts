import type { Game } from "../../game";
import type { Runner } from "./runner";
import { timersIn } from "../../../ba-sim/utils/penance/runner-timers";
import { killsRunner } from "./runner-actions";
import { runnerPath } from "./runner-movement";

/** How a runner reacts to food disappearing, by when it happens. */
export type Crash = "hard" | "soft" | "multi";

export interface PredictedEat {
  readonly coreTimer: number;
  readonly npcInt: number;
  readonly crash: Crash;
}

// crash tables, by core timer. A multi needs Npc Int 0, and a soft crash 1
const CRASH_TICKS: Record<"own" | "lowerId", { readonly multi: number; readonly soft: readonly number[] }> = {
  // a runner eating good food that doesn't kill it
  own: { multi: 2, soft: [1, 2, 3] },
  // the higher ID runners in a stack, when the lowest ID one eats their food
  lowerId: { multi: 3, soft: [1, 2, 3, 4] },
};

/**
 * Predicts the core timer and Npc Int a runner eats its target on if it walks straight there, and the crash the eat
 * sets off. Food that kills the runner at the trap gives the crash the rest of a stack on it sees. Bad food acts like a
 * hard crash.
 */
export function predictEat(game: Game, runner: Runner): PredictedEat | null {
  const target = runner.target;
  if (target === null || runner.dying || !game.ground.contains(target)) {
    return null;
  }
  // a runner eats on the tick after it reaches the food
  const ticks = runnerPath(game, runner).length + 1;
  const { coreTimer, npcInt } = timersIn(runner.timers, ticks);
  if (!target.good) {
    return { coreTimer, npcInt, crash: "hard" };
  }
  return { coreTimer, npcInt, crash: crashOn(killsRunner(game, target.tile) ? "lowerId" : "own", coreTimer, npcInt) };
}

function crashOn(eater: "own" | "lowerId", coreTimer: number, npcInt: number): Crash {
  const { multi, soft } = CRASH_TICKS[eater];
  if (npcInt === 0) {
    return coreTimer === multi ? "multi" : "hard";
  }
  return npcInt === 1 && soft.includes(coreTimer) ? "soft" : "hard";
}
