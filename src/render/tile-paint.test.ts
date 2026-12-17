import { describe, expect, it } from "vitest";
import { cornerLines } from "./tile-paint";

describe("cornerLines", () => {
  it("draws a fifth of each edge from every corner, like Corner Tile Indicators' default", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const lines = cornerLines(square, 5);
    expect(lines).toHaveLength(8);
    expect(lines.slice(0, 2)).toEqual([
      { from: { x: 0, y: 0 }, to: { x: 2, y: 0 } },
      { from: { x: 0, y: 0 }, to: { x: 0, y: 2 } },
    ]);
  });
});
