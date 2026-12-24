import { describe, expect, it } from "vitest";
import type { CombatKind, ItemKind, KillingSpec, AttackerApi } from "../../core/api";
import { clawSwitchOf, type SpecPlan } from "./claw-switch";

type Odds = Partial<Record<KillingSpec, Partial<Record<CombatKind, number>>>>;

// a player carrying the items, whose spec kill chances are the odds given
function carrying(odds: Odds, ...items: ItemKind[]): AttackerApi {
  const me = {
    weapon: null,
    count: (kind: ItemKind) => (items.includes(kind) ? 1 : 0),
    specKillChance: (weapon: KillingSpec, target: CombatKind) => odds[weapon]?.[target] ?? 0,
  };
  return { me } as unknown as AttackerApi;
}

const PLAN: SpecPlan = { wield: () => [] };
const BOTH: ItemKind[] = ["burning-claws", "magic-shortbow-i"];

describe("claw switch", () => {
  it("prefers dragon claws whatever the odds", () => {
    const odds = { "magic-shortbow-i": { fighter: 1, ranger: 1 } };
    expect(clawSwitchOf(carrying(odds, "dragon-claws", ...BOTH), PLAN)).toBe("dragon-claws");
  });

  it("picks burning claws or the msb by the better kill chance", () => {
    const burningAhead = { "burning-claws": { fighter: 0.4, ranger: 0.4 }, "magic-shortbow-i": { fighter: 0.37 } };
    const msbAhead = { "burning-claws": { fighter: 0.2, ranger: 0.12 }, "magic-shortbow-i": { fighter: 0.25 } };
    expect(clawSwitchOf(carrying(burningAhead, ...BOTH), PLAN)).toBe("burning-claws");
    expect(clawSwitchOf(carrying(msbAhead, ...BOTH), { ...PLAN, target: "fighter" })).toBe("msb");
  });

  it("averages both kinds without a target", () => {
    const odds = { "burning-claws": { fighter: 0.5, ranger: 0.1 }, "magic-shortbow-i": { fighter: 0.4, ranger: 0.3 } };
    expect(clawSwitchOf(carrying(odds, ...BOTH), PLAN)).toBe("msb");
    expect(clawSwitchOf(carrying(odds, ...BOTH), { ...PLAN, target: "fighter" })).toBe("burning-claws");
  });

  it("uses whichever fill the player carries without comparing", () => {
    expect(clawSwitchOf(carrying({}, "burning-claws"), PLAN)).toBe("burning-claws");
    expect(clawSwitchOf(carrying({}, "magic-shortbow-i"), PLAN)).toBe("msb");
  });
});
