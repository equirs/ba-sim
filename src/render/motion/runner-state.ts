import type { Game } from "../../sim/game";
import { predictEat, type Crash } from "../../sim/penance/runners/eat-prediction";
import type { Runner } from "../../sim/penance/runners/runner";
import { searchesNextTick } from "../../sim/penance/runners/runner-ai";
import { waveSeconds } from "../../sim/wave/schedule";
import { spaced } from "../healer-info";
import { PALETTE } from "../palette";
import type { TextRun } from "../text-run";
import type { DisplayOptions } from "../view";

/** The display options a runner's label follows. */
export type RunnerInfoOptions = Pick<DisplayOptions, "showRunnerState" | "showRunnerEatTimes">;

const CRASH_COLORS: Record<Crash, string> = {
  hard: PALETTE.hardCrash,
  soft: PALETTE.softCrash,
  multi: PALETTE.multiTick,
};

/** Returns a runner's timers and predicted eat time as one line of colored text. Empty if the options show neither. */
export function runnerInfoRuns(game: Game, runner: Runner, options: RunnerInfoOptions): TextRun[] {
  return spaced([
    ...(options.showRunnerState ? timerRuns(game, runner) : []),
    ...(options.showRunnerEatTimes ? eatTimeRuns(game, runner) : []),
  ]);
}

// its number, core timer, Npc Int and hunt timer
function timerRuns(game: Game, runner: Runner): TextRun[] {
  const { coreTimer, npcInt, huntTimer } = runner.timers;
  return [
    { text: `#${runner.id} c${coreTimer} n${npcInt}`, color: PALETTE.runnerState },
    { text: `h${huntTimer}`, color: huntTimerColor(game, runner) },
  ];
}

// the wave time it eats its target, colored by the crash that sets off
function eatTimeRuns(game: Game, runner: Runner): TextRun[] {
  const eat = predictEat(game, runner);
  return eat === null ? [] : [{ text: waveSeconds(eat.tick).toFixed(1), color: CRASH_COLORS[eat.crash] }];
}

// green on a tick it hunted, yellow on the tick before one
function huntTimerColor(game: Game, runner: Runner): string {
  if (runner.searchedOn === game.ticks) {
    return PALETTE.runnerSearching;
  }
  return searchesNextTick(game, runner) ? PALETTE.runnerSearchingNext : PALETTE.runnerState;
}
