import { describe, expect, it } from "vitest";
import type { Rng } from "../rng";
import { clawSpecDamage } from "./claw-spec";

// returns the values in order, each taken as a roll below its bound
function rolls(...values: number[]): Rng {
  return { nextInt: (bound: number) => Math.min(values.shift() ?? 0, bound - 1) } as unknown as Rng;
}

describe("Slice and Dice", () => {
  it("halves each hit after a first swing that lands, the last one more than the third", () => {
    // attack 10 beats defence 0, then the first hit rolls 20 above its minimum of 15
    expect(clawSpecDamage(rolls(10, 0, 5), 10, 10, 30)).toEqual([20, 10, 5, 6]);
  });

  it("splats a missed first swing last", () => {
    // the second swing's hit rolls 9 above its minimum of 11
    expect(clawSpecDamage(rolls(0, 5, 10, 0, 9), 10, 10, 30)).toEqual([20, 10, 11, 0]);
  });

  it("splits from the third swing when it lands first", () => {
    const missTwice = [0, 5, 0, 5];
    expect(clawSpecDamage(rolls(...missTwice, 10, 0, 0), 10, 10, 30)).toEqual([7, 8, 0, 0]);
  });

  it("deals 2 split over the swings two times in three when all four miss", () => {
    const missAll = [0, 5, 0, 5, 0, 5, 0, 5];
    expect(clawSpecDamage(rolls(...missAll, 0, 2), 10, 10, 30)).toEqual([1, 0, 1, 0]);
    expect(clawSpecDamage(rolls(...missAll, 2), 10, 10, 30)).toEqual([0, 0, 0, 0]);
  });
});
