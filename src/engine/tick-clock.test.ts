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

  it("skips ahead instead of replaying a long gap", () => {
    let ticks = 0;
    const clock = new TickClock(() => ticks++, 600);
    clock.update(0);
    clock.update(60_000);
    expect(ticks).toBe(5);
    expect(clock.progress(60_000)).toBe(0);
  });
});
