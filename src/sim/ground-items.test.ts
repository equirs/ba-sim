import { describe, expect, it } from "vitest";
import { GroundItems } from "./ground-items";
import { tile } from "./tile";

describe("GroundItems", () => {
  it("lists a tile's items newest first", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(3, 3), good: true });
    ground.add({ kind: "worms", tile: tile(3, 3), good: false });
    expect(ground.at(tile(3, 3)).map((item) => item.kind)).toEqual(["worms", "tofu"]);
  });

  it("keeps each 8x8 zone separate", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(7, 7), good: true });
    ground.add({ kind: "tofu", tile: tile(8, 7), good: true });
    expect(ground.inZoneOf(tile(0, 0))).toHaveLength(1);
    expect(ground.inZoneOf(tile(15, 0))).toHaveLength(1);
  });

  it("takes the oldest item of a kind, leaving the newest that runners target", () => {
    const ground = new GroundItems();
    ground.add({ kind: "tofu", tile: tile(3, 3), good: false });
    ground.add({ kind: "worms", tile: tile(3, 3), good: true });
    ground.add({ kind: "tofu", tile: tile(3, 3), good: true });
    expect(ground.takeOldest(tile(3, 3), "tofu")?.good).toBe(false);
    expect(ground.at(tile(3, 3)).map((item) => [item.kind, item.good])).toEqual([
      ["tofu", true],
      ["worms", true],
    ]);
  });
});
