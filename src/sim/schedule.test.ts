import { describe, expect, it } from "vitest";
import { nextCall } from "./calls";
import { FOODS } from "./items";
import { Rng } from "./rng";
import { isCallChangeTick, isSpawnTick, waveSeconds } from "./schedule";

describe("schedule", () => {
  it("changes calls at 30s intervals on the wave clock", () => {
    expect([1, 50, 51, 101].map(isCallChangeTick)).toEqual([false, false, true, true]);
    expect(waveSeconds(51)).toBeCloseTo(30);
  });

  it("spawns every 10 ticks", () => {
    expect([0, 9, 10, 20].map(isSpawnTick)).toEqual([false, false, true, true]);
  });
});

describe("nextCall", () => {
  it("always picks a different food", () => {
    const rng = new Rng(3);
    for (const food of FOODS) {
      for (let i = 0; i < 20; i++) {
        expect(nextCall(food, rng)).not.toBe(food);
      }
    }
  });
});
