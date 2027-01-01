import type { Game } from "../../game";
import type { Runner } from "./runner";
import { timersIn } from "../../../ba-sim/utils/penance/runner-timers";
import { killsRunner } from "./runner-actions";
import { ticksToFood } from "./runner-movement";

/** How a runner reacts to food disappearing, by when it happens. */
export type Crash = "hard" | "soft" | "multi";

export interface PredictedEat {
  /** The wave tick of the eat. */
  readonly tick: number;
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
 * Predicts the tick a runner eats its target on, and the crash the eat sets off. If players block the food, that's the
 * eat they'd get by stepping off now. Food that kills the runner at the trap gives the crash the rest of a stack on it
 * sees. Bad food acts like a hard crash.
 */
export function predictEat(game: Game, runner: Runner): PredictedEat | null {
  const target = runner.target;
  if (target === null || runner.dying || !game.ground.contains(target)) {
    return null;
  }
  const walk = ticksToFood(game, runner, target.tile);
  if (walk === null) {
    return null;
  }
  // a runner eats on the tick after it reaches the food
  const ticks = walk + 1;
  const tick = game.ticks + ticks;
  if (!target.good) {
    return { tick, crash: "hard" };
  }
  const { coreTimer, npcInt } = timersIn(runner.timers, ticks);
  return { tick, crash: crashOn(killsRunner(game, target.tile) ? "lowerId" : "own", coreTimer, npcInt) };
}

function crashOn(eater: "own" | "lowerId", coreTimer: number, npcInt: number): Crash {
  const { multi, soft } = CRASH_TICKS[eater];
  if (npcInt === 0) {
    return coreTimer === multi ? "multi" : "hard";
  }
  return npcInt === 1 && soft.includes(coreTimer) ? "soft" : "hard";
}
