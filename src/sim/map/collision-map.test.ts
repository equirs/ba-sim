import { describe, expect, it } from "vitest";
import { tile } from "../tile";
import { WALL_EAST, WALL_NORTH } from "./flags";
import { mapFromRows } from "./test-map";

describe("CollisionMap", () => {
  const open = mapFromRows(["...", "...", "..."]);

  it("allows steps between open tiles", () => {
    expect(open.canStep(tile(1, 1), 1, 1)).toBe(true);
    expect(open.canStep(tile(1, 1), -1, 0)).toBe(true);
  });

  it("blocks steps off the map", () => {
    expect(open.canStep(tile(0, 0), -1, 0)).toBe(false);
    expect(open.canStep(tile(2, 2), 0, 1)).toBe(false);
  });

  it("blocks entering an object", () => {
    const map = mapFromRows(["...", ".#.", "..."]);
    expect(map.canStep(tile(0, 1), 1, 0)).toBe(false);
    expect(map.isWalkable(tile(1, 1))).toBe(false);
  });

  it("blocks crossing a wall from either side", () => {
    // wall on the north edge of (1, 1)
    const map = mapFromRows(["...", "...", "..."], [{ x: 1, y: 1, flags: WALL_NORTH }]);
    expect(map.canStep(tile(1, 2), 0, -1)).toBe(false);
    expect(map.canStep(tile(1, 0), 0, 1)).toBe(true);
  });

  it("blocks diagonals that cut a corner", () => {
    const map = mapFromRows(["...", "#..", "..."]);
    expect(map.canStep(tile(1, 0), -1, 1)).toBe(false);
    expect(map.canStep(tile(1, 0), 1, 1)).toBe(true);
  });

  it("blocks diagonals past a wall on the adjacent tile", () => {
    const map = mapFromRows(["...", "...", "..."], [{ x: 0, y: 1, flags: WALL_EAST }]);
    expect(map.canStep(tile(1, 0), -1, 1)).toBe(false);
  });
});
