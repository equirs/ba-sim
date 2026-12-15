import { describe, expect, it } from "vitest";
import type { Rng } from "../rng";
import { burningClawSpecDamage, maxBurningClawSpecDamage } from "./burning-claw-spec";

// returns the values in order, each taken as a roll below its bound
function rolls(...values: number[]): Rng {
  return { nextInt: (bound: number) => Math.min(values.shift() ?? 0, bound - 1) } as unknown as Rng;
}

const MISS = [0, 5];
const HIT = [10, 0];

describe("Burning barrage", () => {
  it("splits a first swing's 75% to 175% total a quarter, a quarter and a half", () => {
    // the wiki's max hit 39 gives totals 29 to 68
    expect(burningClawSpecDamage(rolls(...HIT, 11), 10, 10, 39)).toEqual({ hits: [10, 10, 20], burnChance: 0.15 });
    expect(maxBurningClawSpecDamage(39)).toEqual({ hits: [17, 17, 34], burnChance: 0.15 });
  });

  it("moves 1 from each of the second swing's halves to the third hit", () => {
    // a total of 16 from max hit 20, whose second swing's totals start at 10
    expect(burningClawSpecDamage(rolls(...MISS, ...HIT, 6), 10, 10, 20)).toEqual({ hits: [7, 7, 2], burnChance: 0.3 });
  });

  it("moves 1 to each of the first two hits from the third swing's total", () => {
    // a total of 9 from max hit 20, whose third swing's totals start at 5
    const hits = burningClawSpecDamage(rolls(...MISS, ...MISS, ...HIT, 4), 10, 10, 20);
    expect(hits).toEqual({ hits: [1, 1, 7], burnChance: 0.45 });
  });

  it("deals 0, 1 or 2 without a burn when all three swings miss", () => {
    const missAll = [...MISS, ...MISS, ...MISS];
    expect(burningClawSpecDamage(rolls(...missAll, 0), 10, 10, 20)).toEqual({ hits: [0, 0, 0], burnChance: 0 });
    expect(burningClawSpecDamage(rolls(...missAll, 4), 10, 10, 20)).toEqual({ hits: [2, 0, 0], burnChance: 0 });
  });
});
