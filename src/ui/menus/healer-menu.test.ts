import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { healerTarget } from "./healer-menu";

const ALL_INFO = { healerLabel: "index", showPoisonCounts: true, showHealerDeathTimes: true } as const;
const NO_INFO = { healerLabel: "none", showPoisonCounts: false, showHealerDeathTimes: false } as const;

function spawnedHealer() {
  const { game } = testGame({ wave: 9 });
  while (game.healers.list.length === 0) {
    game.tick();
  }
  return { game, healer: game.healers.list[0]! };
}

describe("healer menu targets", () => {
  it("shows only the name with menu info off", () => {
    const { game, healer } = spawnedHealer();
    expect(healerTarget(game, healer.id, null)).toEqual({ name: "Penance Healer", kind: "npc" });
  });

  it("has no health before any health bar", () => {
    const { game, healer } = spawnedHealer();
    expect(healerTarget(game, healer.id, NO_INFO).health).toBeUndefined();
  });

  it("has the health bar's share of health", () => {
    const { game, healer } = spawnedHealer();
    healer.takeHit(healer.maxHitpoints / 2, game.ticks, { style: "damage", by: null });
    expect(healerTarget(game, healer.id, NO_INFO).health).toBe(0.5);
  });

  it("adds the number, poison count and death time", () => {
    const { game, healer } = spawnedHealer();
    healer.hitpoints = 8;
    healer.eatFood(game.ticks);
    const death = healer.naturalDeathTick(game.ticks)!;
    expect(healerTarget(game, healer.id, ALL_INFO).suffix!.map(({ text }) => text)).toEqual([
      `#${healer.id}`,
      "x1",
      (death * 0.6).toFixed(1),
    ]);
  });

  it("leaves out the death time of a healer that outlives its poison", () => {
    const { game, healer } = spawnedHealer();
    healer.eatFood(game.ticks);
    expect(healerTarget(game, healer.id, ALL_INFO).suffix!.map(({ text }) => text)).toEqual([`#${healer.id}`, "x1"]);
  });
});
