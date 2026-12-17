import { describe, expect, it } from "vitest";
import { clickboxEdges, type Segment } from "./clickbox-edges";

// a square hull from (x0, y0) to (x1, y1), whose turns have a positive cross product
const square = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

const length = (segments: readonly Segment[]) =>
  segments.reduce((sum, { from, to }) => sum + Math.hypot(to.x - from.x, to.y - from.y), 0);

describe("clickboxEdges", () => {
  it("outlines one rect inside a larger hull", () => {
    const edges = clickboxEdges([{ left: 2, top: 2, right: 6, bottom: 5 }], square(0, 0, 10, 10));
    expect(edges).toHaveLength(4);
    expect(length(edges)).toBe(14);
  });

  it("leaves out the lines inside overlapping rects", () => {
    const rects = [
      { left: 0, top: 0, right: 4, bottom: 4 },
      { left: 2, top: 2, right: 6, bottom: 6 },
    ];
    expect(length(clickboxEdges(rects, square(-1, -1, 7, 7)))).toBe(24);
  });

  it("follows the hull where it cuts the rects", () => {
    const edges = clickboxEdges([{ left: 0, top: 0, right: 10, bottom: 10 }], square(2, 2, 8, 8));
    expect(length(edges)).toBeCloseTo(24);
  });

  it("cuts the rects along a slanted hull edge", () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const edges = clickboxEdges([{ left: -2, top: 2, right: 12, bottom: 12 }], triangle);
    // the rect top from x = 0 to 2, the slanted edge from (2, 2) to (10, 10), the bottom and the left side from y = 2
    expect(length(edges)).toBeCloseTo(2 + Math.hypot(8, 8) + 10 + 8, 0);
  });

  it("returns nothing for rects outside the hull", () => {
    expect(clickboxEdges([{ left: 20, top: 20, right: 30, bottom: 30 }], square(0, 0, 10, 10))).toEqual([]);
  });
});
