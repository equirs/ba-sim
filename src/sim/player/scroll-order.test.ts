import { describe, expect, it } from "vitest";
import { WAVE_TEN, WAVES_ONE_TO_NINE } from "../arena-layout";
import { isScroller, seatName, startTile } from "./scroll-order";
import { tile } from "../tile";

describe("scroll orders", () => {
  it("spawn each seat on its slot, as the plugin logs show", () => {
    expect(startTile(WAVES_ONE_TO_NINE, "AAHCD", "main attacker")).toEqual(tile(31, 18));
    expect(startTile(WAVES_ONE_TO_NINE, "AAHCD", "collector")).toEqual(tile(29, 16));
    expect(startTile(WAVES_ONE_TO_NINE, "AHHCD", "2nd healer")).toEqual(tile(30, 17));
    expect(startTile(WAVES_ONE_TO_NINE, "AHHCD", "healer")).toEqual(tile(32, 17));
    expect(startTile(WAVE_TEN, "ACHLD", "leech")).toEqual(tile(32, 16));
  });

  it("spawn the defender last in every order", () => {
    for (const order of ["AAHCD", "AHHCD", "ACHLD"] as const) {
      expect(startTile(WAVES_ONE_TO_NINE, order, "defender")).toEqual(tile(33, 16));
    }
  });

  it("have no slot for a seat the order lacks", () => {
    expect(startTile(WAVES_ONE_TO_NINE, "AHHCD", "2nd attacker")).toBeNull();
  });

  it("make the first seat the scroller", () => {
    expect(isScroller("AAHCD", "main attacker")).toBe(true);
    expect(isScroller("AAHCD", "2nd attacker")).toBe(false);
  });

  it("name the seats as each order does", () => {
    expect((["main attacker", "2nd healer", "healer"] as const).map((seat) => seatName("AHHCD", seat))).toEqual([
      "attacker",
      "2nd healer",
      "main healer",
    ]);
    expect(seatName("ACHLD", "main attacker")).toBe("attacker");
    expect(seatName("AAHCD", "main attacker")).toBe("main attacker");
  });
});
