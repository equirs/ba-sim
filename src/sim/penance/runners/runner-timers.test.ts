import { describe, expect, it } from "vitest";
import { RunnerTimers } from "./runner-timers";

describe("runner timers", () => {
  it("hunt every 3 ticks in every other round of the core timer, counting the spawn tick as 1", () => {
    const timers = new RunnerTimers();
    const hunts: number[] = [];
    for (let tick = 2; tick <= 50; tick++) {
      const runsCore = timers.advanceCore();
      if (timers.advanceHunt()) {
        hunts.push(tick);
      }
      if (runsCore) {
        timers.runCore();
      }
    }
    expect(hunts).toEqual([14, 22, 25, 33, 36, 44]);
  });

  // Npc Int, the core timer and the hunt timer, before and after
  it.each([
    { from: [0, 3, 1], by: -1, to: [0, 2, 0] },
    { from: [0, 3, 1], by: 1, to: [0, 4, 2] },
    { from: [1, 0, 2], by: -1, to: [0, 4, 1] },
    { from: [1, 2, 2], by: -1, to: [1, 1, 2] },
    { from: [3, 0, 0], by: -1, to: [3, 4, 0] },
  ])("shift $from by $by to $to", ({ from, by, to }) => {
    const timers = new RunnerTimers();
    // starts a hunt state, so the hunt timer counts
    timers.npcInt = 1;
    timers.runCore();
    [timers.npcInt, timers.coreTimer, timers.huntTimer] = from as [number, number, number];
    timers.shift(by);
    expect([timers.npcInt, timers.coreTimer, timers.huntTimer]).toEqual(to);
  });
});
