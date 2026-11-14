import { describe, expect, it } from "vitest";
import { callTimerSeconds, WaveSchedule, waveSeconds, waveStamp, waveTick, type ScheduledEvents } from "./schedule";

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
    expect(waveStamp(48)).toBe("[28.8]");
    expect(waveStamp(10)).toBe("[6.0]");
  });

  it("counts down the call timer on whole seconds of the wave timer", () => {
    expect([0, 599].map((ms) => callTimerSeconds(19, ms))).toEqual([19, 19]);
    expect(callTimerSeconds(20, 0)).toBe(18);
    expect([0, 200].map((ms) => callTimerSeconds(18, ms))).toEqual([20, 19]);
  });

  it("turns the call timer over to 30 at 30.0", () => {
    expect([
      callTimerSeconds(0, 0),
      callTimerSeconds(49, 599),
      callTimerSeconds(50, 0),
      callTimerSeconds(100, 0),
    ]).toEqual([30, 1, 30, 30]);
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

  it("holds a spawn check through chained stalls, but changes the call when the first ends", () => {
    const schedule = new WaveSchedule();
    const events = new Map<number, ScheduledEvents>();
    for (let tick = 1; tick <= 104; tick++) {
      if (tick === 100) {
        schedule.stall(tick, 3);
      } else if (tick === 103) {
        schedule.stall(tick, 1);
      }
      events.set(tick, schedule.advance(tick));
    }
    expect(events.get(103)).toEqual({ spawn: false, callChange: true });
    expect(events.get(104)).toEqual({ spawn: true, callChange: false });
  });

  it("pushes nothing back when no spawn check falls in the stall", () => {
    expect(eventTicks(new WaveSchedule(), 40, { 15: 3 }).spawns).toEqual([10, 20, 30, 40]);
  });

  it("tells whether a call change comes between two ticks", () => {
    const schedule = new WaveSchedule();
    expect(schedule.callChangesBetween(0, 50)).toBe(false);
    expect(schedule.callChangesBetween(0, 51)).toBe(true);
    expect(schedule.callChangesBetween(51, 100)).toBe(false);
    schedule.stall(50, 3);
    expect(schedule.callChangesBetween(0, 52)).toBe(false);
    expect(schedule.callChangesBetween(0, 53)).toBe(true);
  });
});
