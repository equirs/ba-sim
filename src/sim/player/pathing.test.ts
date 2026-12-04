import { describe, expect, it } from "vitest";
import { mapFromRows } from "../map/test-map";
import { findPath, pathToClosest } from "./pathing";
import { tile } from "../tile";

describe("findPath", () => {
  const open = mapFromRows(Array.from({ length: 8 }, () => "........"));

  it("returns no checkpoints when already at the destination", () => {
    expect(findPath(open, tile(2, 2), tile(2, 2))).toEqual([]);
  });

  it("goes straight to a tile in line", () => {
    expect(findPath(open, tile(0, 0), tile(5, 0))).toEqual([tile(5, 0)]);
  });

  it("moves straight first, then diagonally", () => {
    expect(findPath(open, tile(0, 0), tile(5, 2))).toEqual([tile(3, 0), tile(5, 2)]);
  });

  it("paths around a wall of objects", () => {
    const map = mapFromRows([
      ".....", //
      ".....",
      ".###.",
      ".....",
      ".....",
    ]);
    const path = findPath(map, tile(2, 0), tile(2, 4));
    expect(path.at(-1)).toEqual(tile(2, 4));
    expect(path.every((checkpoint) => map.isWalkable(checkpoint))).toBe(true);
  });

  it("stops at the closest reachable tile when the destination is blocked", () => {
    const map = mapFromRows([
      ".....", //
      ".###.",
      ".#.#.",
      ".###.",
      ".....",
    ]);
    // (2, 0) and (4, 2) tie on distance to the destination and path length, and x is scanned first
    expect(findPath(map, tile(4, 0), tile(2, 2)).at(-1)).toEqual(tile(2, 0));
  });

  it("stays put when already on the closest reachable tile", () => {
    const map = mapFromRows([
      ".....", //
      ".###.",
      ".#.#.",
      ".###.",
      ".....",
    ]);
    expect(findPath(map, tile(0, 2), tile(2, 2))).toEqual([]);
  });
});

describe("pathToClosest", () => {
  const open = mapFromRows(Array.from({ length: 8 }, () => "........"));

  it("breaks a tie between goals in the client's search order", () => {
    expect(pathToClosest(open, tile(3, 3), [tile(3, 4), tile(4, 3)])).toEqual([tile(4, 3)]);
  });

  it("returns no checkpoints when standing on a goal", () => {
    expect(pathToClosest(open, tile(3, 3), [tile(5, 5), tile(3, 3)])).toEqual([]);
  });
});
