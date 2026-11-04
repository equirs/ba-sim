import { describe, expect, it } from "vitest";
import type { HealerHit } from "../sim/healers/healer";
import { healthBarFill, shownSplats } from "./overheads";

const hit = (tick: number, amount = 4): HealerHit => ({ amount, tick, hitpoints: 10 });

describe("health bar fill", () => {
  it("matches the logged health on a wave 1 healer's 30 point scale", () => {
    expect(healthBarFill(23, 27, 30)).toBe(25);
    expect(healthBarFill(19, 27, 30)).toBe(21);
    expect(healthBarFill(11, 27, 30)).toBe(12);
    expect(healthBarFill(27, 27, 30)).toBe(30);
  });

  it("shows a sliver until the actor reaches 0", () => {
    expect(healthBarFill(1, 1000, 30)).toBe(1);
    expect(healthBarFill(0, 27, 30)).toBe(0);
  });
});

describe("shown hitsplats", () => {
  it("shows a splat for 50 client cycles", () => {
    const hits = [hit(10)];
    expect(shownSplats(hits, 300)).toEqual([{ amount: 4, slot: 0 }]);
    expect(shownSplats(hits, 349)).toEqual([{ amount: 4, slot: 0 }]);
    expect(shownSplats(hits, 350)).toEqual([]);
  });

  it("puts a hit in the slot after the last one showing", () => {
    expect(shownSplats([hit(10), hit(10, 3)], 300)).toEqual([
      { amount: 4, slot: 0 },
      { amount: 3, slot: 1 },
    ]);
  });

  it("reuses slot 0 once earlier splats have ended", () => {
    expect(shownSplats([hit(10), hit(10, 3), hit(20, 2)], 600)).toEqual([{ amount: 2, slot: 0 }]);
  });

  it("drops a fifth hit while four show", () => {
    const hits = [hit(10), hit(10), hit(10), hit(10), hit(10, 1)];
    expect(shownSplats(hits, 300).map(({ amount }) => amount)).toEqual([4, 4, 4, 4]);
  });
});
