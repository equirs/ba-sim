import { describe, expect, it } from "vitest";
import type { CombatNpcView, ItemKind, AttackerApi, WeaponKind } from "../../core/api";
import { fightingBow, taggingBow, tagsFirst } from "./bows";

// a player wearing the weapon and carrying the items
function holding(weapon: WeaponKind | null, ...items: ItemKind[]): AttackerApi {
  return { me: { weapon, count: (kind: ItemKind) => (items.includes(kind) ? 1 : 0) } } as unknown as AttackerApi;
}

describe("bows", () => {
  it("fight with the 3rd age bow or msb, both 3 ticks on Rapid, before the scorching bow", () => {
    expect(fightingBow(holding("scorching-bow", "magic-shortbow-i"))).toBe("magic-shortbow-i");
    expect(fightingBow(holding("scorching-bow", "3rd-age-bow", "magic-shortbow-i"))).toBe("3rd-age-bow");
    expect(fightingBow(holding("scorching-bow"))).toBe("scorching-bow");
  });

  it("tag with the scorching bow when the player holds it", () => {
    expect(taggingBow(holding("magic-shortbow-i", "scorching-bow"))).toBe("scorching-bow");
    expect(taggingBow(holding("3rd-age-bow", "magic-shortbow-i"))).toBe("3rd-age-bow");
  });
});

describe("first shots", () => {
  // a player at (0, 0) with the bows, aiming at a fresh npc the distance away
  const at = (distance: number, hit = false, ...bows: ItemKind[]) => {
    const me = { weapon: null, position: { x: 0, y: 0 }, count: (kind: ItemKind) => (bows.includes(kind) ? 1 : 0) };
    const npc = { position: { x: distance, y: 0 }, hitsplats: hit ? [{}] : [] } as unknown as CombatNpcView;
    return tagsFirst({ me } as unknown as AttackerApi, npc);
  };

  it("tag with the scorching bow beyond the fighting bow's range", () => {
    expect(at(8, false, "scorching-bow", "magic-shortbow-i")).toBe(true);
    expect(at(7, false, "scorching-bow", "magic-shortbow-i")).toBe(false);
  });

  it("skip the tag on an npc already hit, or without a longer bow", () => {
    expect(at(9, true, "scorching-bow", "magic-shortbow-i")).toBe(false);
    expect(at(9, false, "3rd-age-bow", "magic-shortbow-i")).toBe(false);
  });
});
