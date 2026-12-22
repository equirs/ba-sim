import { describe, expect, it } from "vitest";
import { Equipment } from "../../sim/combat/equipment";
import type { Seat } from "../../sim/player/scroll-order";
import { equipmentOptionsAt } from "./equipment-tab";
import { fixedGear } from "./fixed-gear";

const RING_SLOT = { x: 150, y: 180 };
const WEAPON_SLOT = { x: 40, y: 100 };

function optionsAt(slot: typeof RING_SLOT, seat: Seat, hammerEquipped = true) {
  const shown = { equipment: new Equipment(), fixed: fixedGear(seat, { hammerEquipped }) };
  return equipmentOptionsAt({ x: 0, y: 0 }, slot, shown);
}

describe("worn equipment tab", () => {
  it("shows healers an explorer's ring that can't be removed", () => {
    expect(optionsAt(RING_SLOT, "healer")).toMatchObject([
      { action: "Examine", target: { name: "Explorer's ring 4" } },
    ]);
    expect(optionsAt(RING_SLOT, "collector")).toEqual([]);
  });

  it("shows the defender's Imcando hammer only when they brought it", () => {
    expect(optionsAt(WEAPON_SLOT, "defender")).toMatchObject([
      { action: "Examine", target: { name: "Imcando hammer" } },
    ]);
    expect(optionsAt(WEAPON_SLOT, "defender", false)).toEqual([]);
    expect(optionsAt(WEAPON_SLOT, "healer")).toEqual([]);
  });
});
