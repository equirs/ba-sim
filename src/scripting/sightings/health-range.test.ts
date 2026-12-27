import { describe, expect, it } from "vitest";
import { barHitpoints } from "../../sim/penance/healers/healer";
import { afterDamage, barRange, narrowed } from "./health-range";

describe("barRange", () => {
  it("holds every hitpoints the bar's reading shows", () => {
    for (let hitpoints = 1; hitpoints <= 76; hitpoints++) {
      const { low, high } = barRange(barHitpoints(hitpoints, 76), 76);
      expect(hitpoints).toBeGreaterThanOrEqual(low);
      expect(hitpoints).toBeLessThanOrEqual(high);
    }
  });
});

describe("afterDamage", () => {
  it("keeps hitpoints at 0", () => {
    expect(afterDamage({ low: 0, high: 2 }, 3, 76)).toEqual({ low: 0, high: 0 });
  });
});

describe("narrowed", () => {
  it("narrows the range with a splat between two bar readings", () => {
    const before = barRange(barHitpoints(40, 76), 76);
    const range = narrowed(afterDamage(before, 4, 76), barRange(barHitpoints(36, 76), 76));
    expect(range.high - range.low).toBeLessThan(before.high - before.low);
    expect(range.low).toBeLessThanOrEqual(36);
    expect(range.high).toBeGreaterThanOrEqual(36);
  });

  it("takes the new reading when the old range no longer fits", () => {
    expect(narrowed({ low: 50, high: 52 }, { low: 30, high: 32 })).toEqual({ low: 30, high: 32 });
  });
});
