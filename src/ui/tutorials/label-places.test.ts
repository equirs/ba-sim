import { describe, expect, it } from "vitest";
import { inView, LABEL_HEIGHT, labelPlaces } from "./label-places";

const VIEW = { width: 400, height: 300 };
const square = (x: number, y: number) => ({
  polygon: [
    { x, y },
    { x: x + 20, y },
    { x: x + 20, y: y + 20 },
    { x, y: y + 20 },
  ],
  label: "here",
  color: "#ffff00",
});
const places = (...points: ReturnType<typeof square>[]) => labelPlaces(points, VIEW, () => 50);

describe("labelPlaces", () => {
  it("puts a label above its target, or below one near the top", () => {
    const [low, high] = places(square(100, 200), square(300, 10));
    expect(low!.center.y).toBeLessThan(200);
    expect(low!.arrow.to.y).toBeLessThan(200);
    expect(high!.center.y).toBeGreaterThan(30);
  });

  it("keeps labels in the view and off each other", () => {
    const [edge, next] = places(square(0, 200), square(5, 200));
    expect(edge!.center.x).toBeGreaterThanOrEqual(25);
    expect(edge!.center.y - next!.center.y).toBeGreaterThanOrEqual(LABEL_HEIGHT);
  });

  it("tells an outline that lies out of the view", () => {
    expect(inView(square(-30, 50).polygon, VIEW)).toBe(false);
    expect(inView(square(-10, 50).polygon, VIEW)).toBe(true);
  });
});
