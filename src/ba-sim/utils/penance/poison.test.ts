import { describe, expect, it } from "vitest";
import type { HealerView } from "../../core/api";
import { tile } from "../../core/tile";
import { poisonTracker } from "./poison";

function healer(overrides: Partial<HealerView>): HealerView {
  return {
    id: 6,
    sighting: 1,
    idCertain: false,
    position: tile(48, 24),
    destination: tile(48, 24),
    nextPosition: tile(48, 24),
    target: null,
    hitpoints: 40,
    estimatedHitpoints: 40,
    maxHitpoints: 76,
    poisonDamage: 0,
    nextPoisonHit: 200,
    eggDamageNextTick: 0,
    eggHits: [],
    foodsEaten: 1,
    spawnedOn: 60,
    zoneEnteredOn: 60,
    dying: false,
    stunned: false,
    deathCounted: false,
    zombie: false,
    sprayed: null,
    ...overrides,
  };
}

describe("poisonTracker", () => {
  it("counts a healer from its view while another sighting holds its spawn order", () => {
    const tracker = poisonTracker();
    const fortyTwo = healer({ id: 7, sighting: 2, estimatedHitpoints: 8, foodsEaten: 9 });
    tracker.update(100, [healer({ estimatedHitpoints: 40 }), fortyTwo]);
    tracker.update(101, [healer({ sighting: 2, estimatedHitpoints: 8, foodsEaten: 9 }), healer({ id: 7 })]);
    tracker.update(102, [healer({ estimatedHitpoints: 32, foodsEaten: 2 }), fortyTwo]);
    expect(tracker.estimate(healer({ estimatedHitpoints: 32, foodsEaten: 2 })).hitpoints).toBe(32);
  });

  it("keeps counting a healer back in view under the same spawn order", () => {
    const counted = (back: number) => {
      const tracker = poisonTracker();
      tracker.update(100, [healer({})]);
      tracker.update(101, [healer({ sighting: back, estimatedHitpoints: 30 })]);
      return tracker.estimate(healer({ sighting: back })).hitpoints;
    };
    expect(counted(3)).toBe(counted(1));
  });
});
