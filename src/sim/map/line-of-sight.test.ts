import { describe, expect, it } from "vitest";
import { tile } from "../tile";
import { SIGHT_EAST, SIGHT_FULL } from "./flags";
import { hasLineOfSight, npcCanSee, tilesInNpcSight } from "./line-of-sight";
import { mapFromRows } from "./test-map";

const OPEN = Array.from({ length: 8 }, () => "........");

describe("hasLineOfSight", () => {
  it("sees across open floor in any direction", () => {
    const map = mapFromRows(OPEN);
    expect(hasLineOfSight(map, tile(0, 0), tile(7, 3))).toBe(true);
    expect(hasLineOfSight(map, tile(7, 7), tile(2, 0))).toBe(true);
    expect(hasLineOfSight(map, tile(3, 3), tile(3, 3))).toBe(true);
  });

  it("is blocked by a tile that blocks sight on the way", () => {
    const map = mapFromRows(OPEN, [{ x: 3, y: 0, flags: SIGHT_FULL }]);
    expect(hasLineOfSight(map, tile(0, 0), tile(6, 0))).toBe(false);
    expect(hasLineOfSight(map, tile(0, 2), tile(6, 2))).toBe(true);
  });

  it("is blocked by a wall edge only when crossing it", () => {
    // a wall on the east edge of (3, 0) blocks sight going west into that tile
    const map = mapFromRows(OPEN, [{ x: 3, y: 0, flags: SIGHT_EAST }]);
    expect(hasLineOfSight(map, tile(6, 0), tile(0, 0))).toBe(false);
    expect(hasLineOfSight(map, tile(0, 0), tile(6, 0))).toBe(true);
  });

  it("checks an NPC's sight from the player's side", () => {
    const map = mapFromRows(OPEN, [{ x: 3, y: 0, flags: SIGHT_EAST }]);
    expect(npcCanSee(map, tile(0, 0), tile(6, 0))).toBe(false);
    expect(npcCanSee(map, tile(6, 0), tile(0, 0))).toBe(true);
  });
});

describe("tilesInNpcSight", () => {
  it("lists the tiles within 15 that can see the NPC", () => {
    const rows = Array.from({ length: 20 }, () => ".".repeat(20));
    // a wall on the east edge of (3, 0) blocks rays cast west from tiles past it
    const map = mapFromRows(rows, [{ x: 3, y: 0, flags: SIGHT_EAST }]);
    const visible = tilesInNpcSight(map, tile(0, 0));
    expect(visible).toContainEqual(tile(15, 15));
    expect(visible).not.toContainEqual(tile(16, 0));
    expect(visible).not.toContainEqual(tile(6, 0));
    expect(visible).toContainEqual(tile(3, 0));
  });
});
