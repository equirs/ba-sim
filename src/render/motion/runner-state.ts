import type { Game } from "../../sim/game";
import { predictEat, type Crash } from "../../sim/penance/runners/eat-prediction";
import type { Runner } from "../../sim/penance/runners/runner";
import { searchesNextTick } from "../../sim/penance/runners/runner-ai";
import { CORE_PERIOD } from "../../sim/penance/runners/runner-timers";
import { PALETTE } from "../palette";
import type { TextRun } from "../text-run";

const CRASH_COLORS: Record<Crash, string> = {
  hard: PALETTE.hardCrash,
  soft: PALETTE.softCrash,
  multi: PALETTE.multiTick,
};

/**
 * Returns a runner's timers as colored text, in the runner cycle chart's terms: its number, core timer, Npc Int and
 * hunt timer (green on a tick it hunted, yellow on the tick before one). Then the core timer it is predicted to eat on,
 * colored by the crash that sets off.
 */
export function runnerStateRuns(game: Game, runner: Runner): TextRun[] {
  const plain = PALETTE.runnerState;
  const { coreTimer, npcInt, huntTimer } = runner.timers;
  const runs: TextRun[] = [
    { text: `#${runner.id} c${coreTimer} n${npcInt} `, color: plain },
    { text: `h${huntTimer}`, color: huntTimerColor(game, runner) },
  ];
  const eat = predictEat(game, runner);
  if (eat !== null) {
    runs.push({ text: ` e${(eat.cycleTick - 1) % CORE_PERIOD}`, color: CRASH_COLORS[eat.crash] });
  }
  return runs;
}

function huntTimerColor(game: Game, runner: Runner): string {
  if (runner.searchedOn === game.ticks) {
    return PALETTE.runnerSearching;
  }
  return searchesNextTick(game, runner) ? PALETTE.runnerSearchingNext : PALETTE.runnerState;
}
