import { describe, expect, it } from "vitest";
import { EGG_ITEMS as SIM_EGG_ITEMS, FOODS as SIM_FOODS } from "../sim/items/items";
import { EGG_ITEMS, FOODS, isCapeStall, STALL_TICKS } from "./mechanics";

describe("mechanics", () => {
  it("lists the sim's foods and eggs", () => {
    expect([...FOODS].sort()).toEqual([...SIM_FOODS].sort());
    expect([...EGG_ITEMS].sort()).toEqual([...SIM_EGG_ITEMS].sort());
  });

  it("tells the skillcapes from the other stalls", () => {
    expect(isCapeStall("max-cape")).toBe(true);
    expect(isCapeStall("shrink")).toBe(false);
    expect(STALL_TICKS["max-cape"]).toBe(8);
  });
});
