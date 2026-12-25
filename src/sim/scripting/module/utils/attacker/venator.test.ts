import { describe, expect, it } from "vitest";
import type { AttackerApi, CombatNpcView } from "../../core/api";
import { cleanUpBow } from "./venator";

const npc = (id: number, hitpoints: number) =>
  ({
    kind: "fighter",
    id,
    sighting: id,
    hitpoints,
    position: { x: id * 5, y: 0 },
    dying: false,
    hitsplats: [],
  }) as unknown as CombatNpcView;

describe("cleanUpBow", () => {
  // the bow for the first of the fighters
  const bow = (hitpoints: readonly number[], more = {}) => {
    const combatNpcs = hitpoints.map((left, i) => npc(i + 1, left));
    const a = {
      game: { combatNpcs, combatNpcsLeft: 2, combatNpcsToSpawn: 0, ...more },
      me: { position: { x: 0, y: 0 }, xpDrops: [] },
    };
    return cleanUpBow(a as unknown as AttackerApi, combatNpcs[0]!);
  };

  it("is the dark bow for a lone one its two arrows likely kill", () => {
    expect(bow([25])).toBe("dark-bow");
  });

  it("is a faster bow for one a single arrow likely kills, or one with too many hitpoints", () => {
    expect(bow([10])).toBe("bow");
    expect(bow([56])).toBe("bow");
  });

  it("is a faster bow with another one nearby or still to spawn", () => {
    expect(bow([25, 56])).toBe("bow");
    expect(bow([25], { combatNpcsToSpawn: 1 })).toBe("bow");
  });

  it("is the dark bow for the last one left", () => {
    expect(bow([56], { combatNpcsLeft: 1 })).toBe("dark-bow");
  });
});
