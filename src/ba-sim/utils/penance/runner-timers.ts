import type { RunnerView } from "../../core/api";
import { RUNNER_CORE_TICKS, RUNNER_HUNT_TICKS } from "../../mechanics";

/** The timers that decide when a runner looks for food and takes its free movement. */
export type RunnerTimersView = Pick<RunnerView, "coreTimer" | "npcInt" | "hunting" | "huntTimer">;

/** A runner's timers after a tick, and what it does on that tick. */
export interface TimerStep extends RunnerTimersView {
  readonly searches: boolean;
  readonly movesFreely: boolean;
}

/** Returns the timers a tick later, if a player renders the runner and it doesn't target or lose food. */
export function nextTimers({ coreTimer, npcInt, hunting, huntTimer }: RunnerTimersView): TimerStep {
  const hunt = hunting ? (huntTimer + 1) % RUNNER_HUNT_TICKS : huntTimer;
  const step = { huntTimer: hunt, searches: hunting && hunt === 0 };
  if (coreTimer + 1 < RUNNER_CORE_TICKS) {
    return { ...step, coreTimer: coreTimer + 1, npcInt, hunting, movesFreely: false };
  }
  const nextInt = npcInt === 0 ? 1 : npcInt - 1;
  return { ...step, coreTimer: 0, npcInt: nextInt, hunting: nextInt === 0, movesFreely: nextInt === 1 };
}

/** Returns the timers the given ticks later, like {@link nextTimers}. */
export function timersIn(timers: RunnerTimersView, ticks: number): RunnerTimersView {
  let later = timers;
  for (let i = 0; i < ticks; i++) {
    later = nextTimers(later);
  }
  return later;
}

/** Returns the ticks until the first step that passes the check, or null if none does within the given ticks. */
export function ticksUntilStep(
  timers: RunnerTimersView,
  within: number,
  check: (step: TimerStep) => boolean,
): number | null {
  let step: RunnerTimersView = timers;
  for (let ticks = 1; ticks <= within; ticks++) {
    const next = nextTimers(step);
    if (check(next)) {
      return ticks;
    }
    step = next;
  }
  return null;
}
