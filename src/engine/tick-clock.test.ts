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

  it("stops ticking while paused and waits a full tick after resuming", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.setPaused(true, 100);
    clock.update(5000);
    expect(ticks).toBe(0);
    expect(clock.progress(5000)).toBe(1);
    clock.setPaused(false, 5000);
    clock.update(5599);
    expect(ticks).toBe(0);
    clock.update(5600);
    expect(ticks).toBe(1);
  });

  it("stops catching up once a tick pauses it", () => {
    let ticks = 0;
    const clock: TickClock = new TickClock(() => {
      ticks++;
      clock.setPaused(true, 0);
    }, 600);
    clock.update(0);
    clock.update(3000);
    expect(ticks).toBe(1);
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
