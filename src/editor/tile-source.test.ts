import { describe, expect, it } from "vitest";
import { tileAt } from "./tile-source";

describe("tileAt", () => {
  it("finds the tile(x, y) under a column", () => {
    const line = "yield* d.walkTo(tile(30, 41));";
    expect(tileAt(line, line.indexOf("30"))).toEqual({ x: 30, y: 41 });
    expect(tileAt(line, 2)).toBeNull();
  });
});
