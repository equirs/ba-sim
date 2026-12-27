import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import { markChange, marksAt } from "./script-marks";

describe("script marks", () => {
  const changes = [
    markChange(2, tile(30, 30), { label: "wait here" }),
    markChange(3, tile(31, 30), { color: "#ff0000" }),
    markChange(5, tile(30, 30), null),
  ];

  it("shows marks from the tick they were made until unmarked", () => {
    expect(marksAt(changes, 1, null)).toEqual([]);
    expect(marksAt(changes, 3, null)).toEqual([
      { tile: tile(30, 30), label: "wait here", color: "#ffff00" },
      { tile: tile(31, 30), label: "", color: "#ff0000" },
    ]);
    expect(marksAt(changes, 5, null).map((mark) => mark.tile)).toEqual([tile(31, 30)]);
  });

  it("clears every mark from the tick the script ended", () => {
    expect(marksAt(changes, 7, 6)).toEqual([]);
  });

  it("refuses a mark on something other than a tile, and a color that isn't hex", () => {
    expect(() => markChange(1, { x: "1" }, null)).toThrow(/not a tile/);
    expect(markChange(1, tile(1, 1), { color: "red" }).look?.color).toBe("#ffff00");
  });
});
