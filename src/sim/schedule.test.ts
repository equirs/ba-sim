import { describe, expect, it } from "vitest";
import { nextCall } from "./calls";
import { FOODS } from "./items";
import { Rng } from "./rng";
import { ticksUntilCallChange, WaveSchedule, waveSeconds, waveTick } from "./schedule";

// returns the ticks up to `until` with a spawn check and with a call change
function eventTicks(schedule: WaveSchedule, until: number, stalls: Record<number, number> = {}) {
  const spawns: number[] = [];
  const callChanges: number[] = [];
  for (let tick = 1; tick <= until; tick++) {
    const stall = stalls[tick];
    if (stall !== undefined) {
      schedule.stall(tick, stall);
    }
    const { spawn, callChange } = schedule.advance(tick);
    if (spawn) {
      spawns.push(tick);
    }
    if (callChange) {
      callChanges.push(tick);
    }
  }
  return { spawns, callChanges };
}

describe("schedule", () => {
  it("changes calls at 30.6s on the wave timer, then every 30s", () => {
    expect(eventTicks(new WaveSchedule(), 110).callChanges).toEqual([51, 101]);
    expect(waveSeconds(51)).toBeCloseTo(30.6);
    expect(waveSeconds(101)).toBeCloseTo(60.6);
  });

  it("spawns every 10 ticks, on whole multiples of 6s", () => {
    expect(eventTicks(new WaveSchedule(), 30).spawns).toEqual([10, 20, 30]);
    expect(waveSeconds(10)).toBeCloseTo(6);
  });

  it("counts the ticks until the usual call change", () => {
    expect([0, 1, 7, 50, 51].map((tick) => ticksUntilCallChange(tick))).toEqual([51, 50, 44, 1, 50]);
  });

  // the main clicks the Herblore cape at 30.0, so the stall starts on tick 51
  it("holds the first call and the spawn through a Herblore cape stall, until 39.0", () => {
    const { spawns, callChanges } = eventTicks(new WaveSchedule(), 110, { 51: 14 });
    expect(callChanges).toEqual([waveTick(39.0), 101]);
    expect(spawns).toEqual([10, 20, 30, 40, 50, 65, 75, 85, 95, 105]);
  });

  it("pushes a spawn back a tick when a 1-tick stall starts on it", () => {
    expect(eventTicks(new WaveSchedule(), 40, { 20: 1 }).spawns).toEqual([10, 21, 31]);
  });

  it("pushes nothing back when no spawn check falls in the stall", () => {
    expect(eventTicks(new WaveSchedule(), 40, { 15: 3 }).spawns).toEqual([10, 20, 30, 40]);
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
