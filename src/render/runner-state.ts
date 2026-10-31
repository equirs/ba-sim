import type { Game } from "../sim/game";
import { predictEat, type Crash } from "../sim/runners/eat-prediction";
import type { Runner } from "../sim/runners/runner";
import { searchesNextTick } from "../sim/runners/runner-ai";
import { PALETTE } from "./palette";

/** A stretch of text in one color. */
export interface TextRun {
  readonly text: string;
  readonly color: string;
}

const CRASH_COLORS: Record<Crash, string> = {
  hard: PALETTE.hardCrash,
  soft: PALETTE.softCrash,
  multi: PALETTE.multiTick,
};

/**
 * Returns a runner's cycle state as colored text: its number, its cycle tick (green on a tick it searched for food,
 * yellow on the tick before one), its movement count, and the cycle tick it is predicted to eat on, colored by the
 * crash that sets off.
 */
export function runnerStateRuns(game: Game, runner: Runner): TextRun[] {
  const plain = PALETTE.runnerState;
  const runs: TextRun[] = [
    { text: `#${runner.id} `, color: plain },
    { text: `c${runner.cycleTick}`, color: cycleTickColor(game, runner) },
    { text: ` m${runner.movementCount}`, color: plain },
  ];
  const eat = predictEat(game, runner);
  if (eat !== null) {
    runs.push({ text: ` e${eat.cycleTick}`, color: CRASH_COLORS[eat.crash] });
  }
  return runs;
}

function cycleTickColor(game: Game, runner: Runner): string {
  if (runner.searchedOn === game.ticks) {
    return PALETTE.runnerSearching;
  }
  return searchesNextTick(game, runner) ? PALETTE.runnerSearchingNext : PALETTE.runnerState;
}
