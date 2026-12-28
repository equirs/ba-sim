import type { Runner } from "./runner";
import type { RunnerTimers } from "./runner-timers";

/** Sets a test runner's timers. The ones left out keep their value from a spawn. */
export function setTimers(
  runner: Runner,
  timers: Partial<Pick<RunnerTimers, "coreTimer" | "npcInt" | "hunting" | "huntTimer">>,
): void {
  Object.assign(runner.timers, timers);
}
