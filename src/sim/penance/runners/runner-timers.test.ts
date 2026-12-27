import { describe, expect, it } from "vitest";
import { RunnerTimers } from "./runner-timers";

describe("runner timers", () => {
  it("hunt on the runner cycle chart's ticks, counting the spawn tick as 1", () => {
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

  it("convert to and from the cycle tick, movement count and blugh cooldown", () => {
    const timers = new RunnerTimers();
    const cases = [
      ...Array.from({ length: 10 }, (_, i) => [0, 1, 2, 3].map((count) => [i + 1, count, 0])).flat(),
      [3, 0, 3],
      [8, 0, 2],
      [2, 0, 1],
    ];
    for (const [cycleTick, movementCount, blughCooldown] of cases) {
      timers.setCycle(cycleTick!, movementCount!, blughCooldown!);
      expect(timers, `c${cycleTick} m${movementCount} b${blughCooldown}`).toMatchObject({
        cycleTick,
        movementCount,
        blughCooldown,
      });
    }
  });
});
