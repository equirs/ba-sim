import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import {
  afterFood,
  afterSplat,
  damageOn,
  expectedHitpoints,
  matchCost,
  nextHitAfter,
  nextPoisonTick,
  replayPoison,
  unseenDeathCosts,
  type Remembered,
} from "./healer-matching";
import { RULED_OUT } from "./assignment";

const remembered = (fields: Partial<Remembered> = {}): Remembered => ({
  position: tile(46, 22),
  seenOn: 100,
  bar: null,
  poison: null,
  health: null,
  foods: 0,
  dead: false,
  seen: true,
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
    expect(matchCost(remembered(), { from: tile(46, 33), fromTick: 105, bars: [], splats: [], noBars: [] }, 76)).toBe(
      RULED_OUT,
    );
    expect(matchCost(remembered(), { from: tile(46, 27), fromTick: 105, bars: [], splats: [], noBars: [] }, 76)).toBe(
      0,
    );
    expect(
      matchCost(
        remembered({ dead: true }),
        { from: tile(46, 22), fromTick: 105, bars: [], splats: [], noBars: [] },
        76,
      ),
    ).toBe(RULED_OUT);
  });

  it("rules out a healer its poison killed for a living sighting, not for a dying one", () => {
    const poisoned = remembered({
      health: { low: 4, high: 4, tick: 100 },
      poison: { damage: 4, onTick: 100, hitsAtLevel: 0 },
    });
    const sighting = { from: tile(46, 22), fromTick: 107, bars: [], splats: [], noBars: [] };
    expect(matchCost(poisoned, sighting, 76)).toBe(RULED_OUT);
    expect(matchCost(poisoned, { ...sighting, dying: true }, 76)).toBeLessThan(RULED_OUT);
  });

  it("costs more for a health bar further from the expected hitpoints", () => {
    const evidence = (hitpoints: number) => ({
      from: tile(46, 22),
      fromTick: 105,
      bars: [{ hitpoints, tick: 105 }],
      splats: [],
      noBars: [],
    });
    const near = matchCost(remembered(), evidence(74), 76);
    const far = matchCost(remembered(), evidence(40), 76);
    expect(near).toBeLessThan(far);
  });
});

describe("matchCost deaths", () => {
  const sighting = { from: tile(46, 22), fromTick: 110, bars: [], splats: [], noBars: [] };
  const poison = { damage: 4, onTick: 100, hitsAtLevel: 1 };

  it("rules out a healer its poison has killed since it was last seen", () => {
    const dying = remembered({ poison, health: { low: 3, high: 3, tick: 100 } });
    expect(matchCost(dying, sighting, 76)).toBe(RULED_OUT);
  });

  it("keeps a zombie last seen at 0 hitpoints", () => {
    const zombie = remembered({ poison, health: { low: 0, high: 0, tick: 100 } });
    expect(matchCost(zombie, sighting, 76)).toBeLessThan(RULED_OUT);
  });
});

describe("matchCost of a healer not seen since its spawn", () => {
  const unseen = remembered({ seen: false, seenOn: 100, position: tile(42, 45) });
  const bar = (hitpoints: number, tick: number) => ({
    from: tile(42, 45),
    fromTick: tick,
    bars: [{ hitpoints, tick }],
    splats: [],
    noBars: [],
  });

  it("fits any bar its feeding since the spawn could reach", () => {
    expect(Math.abs(matchCost(unseen, bar(30, 120), 76) - matchCost(unseen, bar(70, 120), 76))).toBeLessThan(1);
  });

  it("pairs the healthier healer with the younger", () => {
    const old = remembered({ seen: false, seenOn: 30, position: tile(42, 45) });
    const young = remembered({ seen: false, seenOn: 70, position: tile(42, 45) });
    const paired = (healthy: number, hurt: number) =>
      matchCost(healthy === 70 ? young : old, bar(52, 76), 60) + matchCost(hurt === 70 ? young : old, bar(3, 76), 60);
    expect(paired(70, 30)).toBeLessThan(paired(30, 70));
  });

  it("costs a bar lower than feeding could reach by then", () => {
    expect(matchCost(unseen, bar(2, 108), 76)).toBeGreaterThan(matchCost(unseen, bar(70, 108), 76));
  });
});

describe("matchCost without a health bar", () => {
  const poisoned = remembered({ poison: { damage: 4, onTick: 100, hitsAtLevel: 1 } });
  const quiet = (noBars: number[]) => ({ from: tile(46, 22), fromTick: 104, bars: [], splats: [], noBars });

  it("costs a poisoned healer whose bar would show from a recent hit", () => {
    expect(matchCost(poisoned, quiet([104]), 76)).toBeGreaterThan(0);
    expect(matchCost(remembered(), quiet([104]), 76)).toBe(0);
  });
});

describe("matchCost splats", () => {
  const poisoned = remembered({ poison: { damage: 3, onTick: 100, hitsAtLevel: 1 } });
  const splat = (damage: number, tick: number) => ({
    from: tile(46, 22),
    fromTick: 104,
    bars: [],
    splats: [{ damage, tick }],
    noBars: [],
  });

  it("costs a splat off the timer or off the poison's level", () => {
    expect(matchCost(poisoned, splat(3, 105), 76)).toBe(0);
    expect(matchCost(poisoned, splat(3, 106), 76)).toBeGreaterThan(0);
    expect(matchCost(poisoned, splat(2, 105), 76)).toBeGreaterThan(0);
  });
});

describe("unseenDeathCosts", () => {
  it("takes the oldest healers not seen since their spawn for the deaths the player missed", () => {
    const memory = (id: number) => remembered({ seen: id === 1 });
    expect([...unseenDeathCosts([1, 2, 4, 5], memory, 1).keys()]).toEqual([2]);
    expect(unseenDeathCosts([1, 2, 4, 5], memory, 0).size).toBe(0);
  });
});

describe("nextPoisonTick", () => {
  it("keeps an unpoisoned healer's timer from its spawn", () => {
    expect(nextPoisonTick(null, 90, 93)).toBe(95);
    expect(nextPoisonTick(null, 90, 100)).toBe(95);
  });

  it("stays on the hit a run out poison deals nothing", () => {
    const poison = { damage: 1, onTick: 100, hitsAtLevel: 5 };
    expect(nextPoisonTick(poison, 0, 102)).toBe(105);
    expect(nextPoisonTick(poison, 0, 107)).toBe(105);
  });
});
