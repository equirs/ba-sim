import { describe, expect, it } from "vitest";
import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { launcherTarget } from "./launcher-target";

const LAUNCHER = tile(40, 32);

function healer(id: number, position: Tile, overrides: Partial<HealerView> = {}): HealerView {
  return { id, position, dying: false, stunned: false, zoneEnteredOn: 0, ...overrides } as unknown as HealerView;
}

function targetOf(...healers: HealerView[]): number | undefined {
  return launcherTarget({ game: { healers } } as unknown as PlayerApi, LAUNCHER)?.id;
}

describe("launcherTarget", () => {
  it("skips dying and stunned healers", () => {
    const dying = healer(1, tile(40, 34), { dying: true });
    const stunned = healer(2, tile(40, 35), { stunned: true });
    expect(targetOf(dying, stunned, healer(3, tile(40, 38)))).toBe(3);
  });

  it("takes the nearest healer before the westmost zone", () => {
    expect(targetOf(healer(1, tile(36, 32)), healer(2, tile(43, 32)))).toBe(2);
  });

  it("breaks ties by the westmost zone, then the southmost", () => {
    expect(targetOf(healer(1, tile(43, 32)), healer(2, tile(37, 32)))).toBe(2);
    expect(targetOf(healer(1, tile(43, 35)), healer(2, tile(43, 29)))).toBe(2);
  });

  it("breaks ties in a zone by the first to enter it, then the earliest spawn", () => {
    const stack = tile(40, 36);
    const early = healer(2, stack, { zoneEnteredOn: 50 });
    expect(targetOf(healer(1, stack, { zoneEnteredOn: 60 }), early)).toBe(2);
    expect(targetOf(healer(1, stack, { zoneEnteredOn: 50 }), early)).toBe(1);
  });
});
