import { describe, expect, it } from "vitest";
import { RunnerTimers } from "../../../sim/penance/runners/runner-timers";
import { nextTimers, type RunnerTimersView } from "./runner-timers";

const read = ({ coreTimer, npcInt, hunting, huntTimer }: RunnerTimersView) => ({
  coreTimer,
  npcInt,
  hunting,
  huntTimer,
});

// steps the sim's timers and the script helper side by side
function expectSameSteps(timers: RunnerTimers): void {
  let predicted: RunnerTimersView = read(timers);
  for (let tick = 1; tick <= 60; tick++) {
    const runsCore = timers.advanceCore();
    const searches = timers.advanceHunt();
    if (runsCore) {
      timers.runCore();
    }
    const step = nextTimers(predicted);
    expect(step, `tick ${tick}`).toEqual({
      ...read(timers),
      searches,
      movesFreely: runsCore && timers.npcInt === 1,
    });
    predicted = step;
  }
}

describe("nextTimers", () => {
  it("steps like the sim's timers from a spawn", () => {
    expectSameSteps(new RunnerTimers());
  });

  it("steps like the sim's timers after bad food", () => {
    const timers = new RunnerTimers();
    timers.blugh();
    expectSameSteps(timers);
  });
});
