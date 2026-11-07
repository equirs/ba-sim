import { describe, expect, it } from "vitest";
import { damageBy, POISON, type Hit, type HitCause } from "../sim/hits";
import { Player } from "../sim/player";
import { tile } from "../sim/tile";
import { healthBarFill, shownSplats, splatSprite, type ShownSplat } from "./overheads";
import { SPRITES } from "./sprites";

const hit = (tick: number, amount = 4, cause: HitCause = POISON): Hit => ({ amount, tick, hitpoints: 10, ...cause });
const amounts = (splats: readonly ShownSplat[]) => splats.map(({ hit, slot }) => ({ amount: hit.amount, slot }));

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
    expect(amounts(shownSplats(hits, 300))).toEqual([{ amount: 4, slot: 0 }]);
    expect(amounts(shownSplats(hits, 349))).toEqual([{ amount: 4, slot: 0 }]);
    expect(amounts(shownSplats(hits, 350))).toEqual([]);
  });

  it("puts a hit in the slot after the last one showing", () => {
    expect(amounts(shownSplats([hit(10), hit(10, 3)], 300))).toEqual([
      { amount: 4, slot: 0 },
      { amount: 3, slot: 1 },
    ]);
  });

  it("reuses slot 0 once earlier splats have ended", () => {
    expect(amounts(shownSplats([hit(10), hit(10, 3), hit(20, 2)], 600))).toEqual([{ amount: 2, slot: 0 }]);
  });

  it("drops a fifth hit while four show", () => {
    const hits = [hit(10), hit(10), hit(10), hit(10), hit(10, 1)];
    expect(shownSplats(hits, 300).map(({ hit }) => hit.amount)).toEqual([4, 4, 4, 4]);
  });
});

describe("splat sprites", () => {
  const viewer = new Player(tile(40, 33));
  const teammate = new Player(tile(40, 33));

  it("shows the viewer's own damage and blocks apart from a teammate's", () => {
    expect(splatSprite(hit(0, 3, damageBy(viewer)), viewer)).toBe(SPRITES.damageHitsplat);
    expect(splatSprite(hit(0, 0, damageBy(viewer)), viewer)).toBe(SPRITES.blockHitsplat);
    expect(splatSprite(hit(0, 3, damageBy(teammate)), viewer)).toBe(SPRITES.othersDamageHitsplat);
    expect(splatSprite(hit(0, 0, damageBy(teammate)), viewer)).toBe(SPRITES.othersBlockHitsplat);
  });

  it("shows poison whoever dealt it", () => {
    expect(splatSprite(hit(0, 1), viewer)).toBe(SPRITES.poisonHitsplat);
  });
});
