import { describe, expect, it } from "vitest";
import { tile } from "../../sim/tile";
import { stackOffset, stackSlots } from "./stack-layout";

describe("stackSlots", () => {
  it("numbers items within each tile's stack", () => {
    const items = [
      { name: "a", at: tile(1, 1) },
      { name: "b", at: tile(2, 2) },
      { name: "c", at: tile(1, 1) },
    ];
    const slots = stackSlots(items, (item) => item.at);
    expect(items.map((item) => slots.get(item))).toEqual([
      { index: 0, size: 2 },
      { index: 0, size: 1 },
      { index: 1, size: 2 },
    ]);
  });

  it("centres a stack's offsets on the tile", () => {
    expect(stackOffset({ index: 0, size: 1 })).toBe(0);
    expect(stackOffset({ index: 0, size: 2 })).toBeCloseTo(-stackOffset({ index: 1, size: 2 }));
  });
});
