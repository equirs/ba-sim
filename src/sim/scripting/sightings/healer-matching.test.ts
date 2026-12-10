import { describe, expect, it } from "vitest";
import { tile } from "../../tile";
import {
  afterFood,
  afterSplat,
  cheapestAssignment,
  damageOn,
  expectedHitpoints,
  matchCost,
  nextHitAfter,
  replayPoison,
  RULED_OUT,
  type Remembered,
} from "./healer-matching";

const remembered = (fields: Partial<Remembered> = {}): Remembered => ({
  position: tile(46, 22),
  seenOn: 100,
  bar: null,
  poison: null,
  health: null,
  foods: 0,
  dead: false,
  ...fields,
});

describe("poison timing", () => {
  it("hits every 5 ticks after its tick", () => {
    const poison = { damage: 4, onTick: 100, hitsAtLevel: 1 };
    expect(nextHitAfter(poison, 100)).toBe(105);
    expect(nextHitAfter(poison, 104)).toBe(105);
    expect(nextHitAfter(poison, 105)).toBe(110);
  });

  it("drops a level after the fifth hit at it", () => {
    const fed = { damage: 4, onTick: 100, hitsAtLevel: 0 };
    expect([105, 125, 130].map((tick) => damageOn(fed, tick))).toEqual([4, 4, 3]);
    const seenTwice = { damage: 3, onTick: 100, hitsAtLevel: 2 };
    expect([115, 120].map((tick) => damageOn(seenTwice, tick))).toEqual([3, 2]);
  });

  it("takes the poison's hits off the last bar", () => {
    const poisoned = remembered({
      bar: { hitpoints: 40, tick: 100 },
      poison: { damage: 4, onTick: 100, hitsAtLevel: 1 },
    });
    expect(expectedHitpoints(poisoned, 76, 111)).toBe(32);
  });
});

describe("afterFood", () => {
  it("keeps a fresh spawn's timer when the food lands before its first hit", () => {
    expect(nextHitAfter(afterFood(null, 100, 102), 102)).toBe(105);
    expect(nextHitAfter(afterFood(null, 100, 106), 106)).toBe(111);
  });

  it("counts hits from the timer's last hit before the food", () => {
    expect(afterFood({ damage: 3, onTick: 55, hitsAtLevel: 4 }, 0, 67)).toEqual({
      damage: 4,
      onTick: 65,
      hitsAtLevel: 0,
    });
  });

  it("keeps a poisoned healer's timer", () => {
    const poisoned = { damage: 2, onTick: 100, hitsAtLevel: 1 };
    expect(afterFood(poisoned, 0, 103)).toEqual({ damage: 4, onTick: 100, hitsAtLevel: 0 });
  });
});

describe("replayPoison", () => {
  it("continues the remembered level count through the splats seen", () => {
    const remembered = { damage: 3, onTick: 85, hitsAtLevel: 2 };
    const poison = replayPoison(remembered, [{ kind: "splat", damage: 3, tick: 95 }], 0);
    expect(poison).toEqual({ damage: 3, onTick: 95, hitsAtLevel: 4 });
    expect(damageOn(poison!, 105)).toBe(2);
  });
});

describe("afterSplat", () => {
  it("counts the unseen hits at the level since the last splat", () => {
    expect(afterSplat({ damage: 3, onTick: 100, hitsAtLevel: 1 }, 3, 115)).toEqual({
      damage: 3,
      onTick: 115,
      hitsAtLevel: 4,
    });
  });
});

describe("matchCost", () => {
  it("rules out a healer seen further than it could walk, or dead", () => {
    expect(matchCost(remembered(), { from: tile(46, 33), fromTick: 105, bars: [], splats: [] }, 76)).toBe(RULED_OUT);
    expect(matchCost(remembered(), { from: tile(46, 27), fromTick: 105, bars: [], splats: [] }, 76)).toBe(0);
    expect(matchCost(remembered({ dead: true }), { from: tile(46, 22), fromTick: 105, bars: [], splats: [] }, 76)).toBe(
      RULED_OUT,
    );
  });

  it("costs more for a health bar further from the expected hitpoints", () => {
    const evidence = (hitpoints: number) => ({
      from: tile(46, 22),
      fromTick: 105,
      bars: [{ hitpoints, tick: 105 }],
      splats: [],
    });
    const near = matchCost(remembered(), evidence(74), 76);
    const far = matchCost(remembered(), evidence(40), 76);
    expect(near).toBeLessThan(far);
  });
});

describe("matchCost splats", () => {
  const poisoned = remembered({ poison: { damage: 3, onTick: 100, hitsAtLevel: 1 } });
  const splat = (damage: number, tick: number) => ({
    from: tile(46, 22),
    fromTick: 104,
    bars: [],
    splats: [{ damage, tick }],
  });

  it("costs a splat off the timer or off the poison's level", () => {
    expect(matchCost(poisoned, splat(3, 105), 76)).toBe(0);
    expect(matchCost(poisoned, splat(3, 106), 76)).toBeGreaterThan(0);
    expect(matchCost(poisoned, splat(2, 105), 76)).toBeGreaterThan(0);
  });
});

describe("cheapestAssignment", () => {
  it("picks each column once for the lowest total", () => {
    expect(
      cheapestAssignment([
        [1, 2],
        [1, 9],
      ]),
    ).toEqual([1, 0]);
  });

  it("leaves a row out when there are more rows than columns", () => {
    expect(cheapestAssignment([[RULED_OUT], [0]])).toEqual([-1, 0]);
  });
});
