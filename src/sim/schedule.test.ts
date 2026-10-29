import { describe, expect, it } from "vitest";
import { nextCall } from "./calls";
import { FOODS } from "./items";
import { Rng } from "./rng";
import { isCallChangeTick, isSpawnTick, ticksUntilCallChange, waveSeconds, waveTick } from "./schedule";

describe("schedule", () => {
  it("changes calls at 30.6s on the wave timer, then every 30s", () => {
    expect([1, 50, 51, 101].map((tick) => isCallChangeTick(tick))).toEqual([false, false, true, true]);
    expect(waveSeconds(51)).toBeCloseTo(30.6);
    expect(waveSeconds(101)).toBeCloseTo(60.6);
  });

  it("counts the ticks until the usual call change", () => {
    expect([0, 1, 7, 50, 51].map((tick) => ticksUntilCallChange(tick))).toEqual([51, 50, 44, 1, 50]);
  });

  it("puts the first call change off when a stall extends the first call, keeping later ones", () => {
    const extended = waveTick(39.0);
    expect([51, extended, 101].map((tick) => isCallChangeTick(tick, extended))).toEqual([false, true, true]);
  });

  it("spawns every 10 ticks, on whole multiples of 6s", () => {
    expect([0, 9, 10, 20].map(isSpawnTick)).toEqual([false, false, true, true]);
    expect(waveSeconds(10)).toBeCloseTo(6);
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
