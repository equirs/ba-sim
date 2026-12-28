import { describe, expect, it } from "vitest";
import { TickClock } from "./tick-clock";

describe("TickClock", () => {
  it("ticks once per interval", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.update(599);
    expect(ticks).toBe(0);
    clock.update(600);
    clock.update(1250);
    expect(ticks).toBe(2);
    expect(clock.progress(1350)).toBeCloseTo(0.25);
  });

  it("plays the tick out when paused, then runs the next one as it resumes", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.update(600);
    clock.pause();
    expect(clock.progress(750)).toBeCloseTo(0.25);
    clock.update(5000);
    expect(ticks).toBe(1);
    expect(clock.progress(5000)).toBe(1);
    clock.resume(5000, { fullTick: false });
    expect(clock.progress(5000)).toBe(1);
    clock.update(5000);
    expect(ticks).toBe(2);
    expect(clock.progress(5150)).toBeCloseTo(0.25);
  });

  it("goes on with the tick when resumed before it played out", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.pause();
    clock.resume(150, { fullTick: false });
    expect(clock.progress(300)).toBeCloseTo(0.5);
    clock.update(599);
    expect(ticks).toBe(0);
    clock.update(600);
    expect(ticks).toBe(1);
  });

  it("shows the tick's end at once when stopped, and can wait a full tick after resuming", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.pause();
    expect(clock.isStopped).toBe(false);
    clock.stop();
    expect(clock.isStopped).toBe(true);
    expect(clock.progress(100)).toBe(1);
    clock.resume(5000, { fullTick: true });
    expect(clock.isStopped).toBe(false);
    clock.update(5599);
    expect(ticks).toBe(0);
    clock.update(5600);
    expect(ticks).toBe(1);
  });

  it("stops catching up once a tick pauses it, and plays that tick out", () => {
    let ticks = 0;
    const clock: TickClock = new TickClock(() => {
      ticks++;
      clock.pause();
    }, 600);
    clock.update(0);
    clock.update(660);
    clock.update(3000);
    expect(ticks).toBe(1);
    expect(clock.progress(750)).toBeCloseTo(0.25);
  });

  it("skips ahead instead of replaying a long gap", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.update(60_000);
    expect(ticks).toBe(5);
    expect(clock.progress(60_000)).toBe(0);
  });
});
