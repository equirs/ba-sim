import { describe, expect, it } from "vitest";
import { EGG_ITEMS as SIM_EGG_ITEMS, FOODS as SIM_FOODS } from "../sim/items/items";
import { RunnerTimers } from "../sim/penance/runners/runner-timers";
import { EGG_ITEMS, FOODS, isCapeStall, RUNNER_SEARCHES, STALL_TICKS } from "./mechanics";

describe("mechanics", () => {
  it("lists the sim's foods and eggs", () => {
    expect([...FOODS].sort()).toEqual([...SIM_FOODS].sort());
    expect([...EGG_ITEMS].sort()).toEqual([...SIM_EGG_ITEMS].sort());
  });

  it("has runners search on the ticks their timers hunt", () => {
    const timers = new RunnerTimers();
    for (const count of [1, 2, 3]) {
      for (let tick = 1; tick <= 5; tick++) {
        timers.setCycle(tick, count, 0);
        expect(RUNNER_SEARCHES[tick + 1] === count).toBe(timers.huntsNextTick);
      }
    }
  });

  it("tells the skillcapes from the other stalls", () => {
    expect(isCapeStall("max-cape")).toBe(true);
    expect(isCapeStall("shrink")).toBe(false);
    expect(STALL_TICKS["max-cape"]).toBe(8);
  });
});
