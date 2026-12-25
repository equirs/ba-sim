import { describe, expect, it } from "vitest";
import type { AttackerApi, CombatNpcView } from "../../core/api";
import { finishingBow } from "./venator";

const npc = (id: number, hitpoints: number) =>
  ({
    kind: "fighter",
    id,
    hitpoints,
    position: { x: id * 9, y: 0 },
    dying: false,
    hitsplats: [],
  }) as unknown as CombatNpcView;

describe("finishingBow", () => {
  // the bow for the first of the fighters
  const bow = (...hitpoints: number[]) => {
    const combatNpcs = hitpoints.map((left, i) => npc(i + 1, left));
    const a = {
      game: { combatNpcs, combatNpcsLeft: combatNpcs.length },
      me: { position: { x: 0, y: 0 }, xpDrops: [] },
    };
    return finishingBow(a as unknown as AttackerApi, combatNpcs[0]!);
  };

  it("is the dark bow for one its two arrows likely kill", () => {
    expect(bow(25, 56)).toBe("dark-bow");
  });

  it("is a faster bow for one a single arrow kills, or one with too many hitpoints", () => {
    expect(bow(5, 56)).toBe("bow");
    expect(bow(56, 56)).toBe("bow");
  });

  it("is the dark bow for the last one left", () => {
    expect(bow(56)).toBe("dark-bow");
  });
});
