import { describe, expect, it } from "vitest";
import { fromMinimap, toMinimap } from "./minimap";

describe("minimap", () => {
  it("keeps north up while the camera faces north", () => {
    expect(toMinimap({ east: 0, north: 8 }, 0)).toEqual({ right: 0, up: 8 });
  });

  it("puts the way the camera faces at the top", () => {
    const facingEast = Math.PI / 2;
    const ahead = toMinimap({ east: 8, north: 0 }, facingEast);
    expect(ahead.right).toBeCloseTo(0);
    expect(ahead.up).toBeCloseTo(8);
  });

  it("finds the ground offset of a point on the turned map", () => {
    const offset = { east: 3, north: -5 };
    const back = fromMinimap(toMinimap(offset, 1.2), 1.2);
    expect(back.east).toBeCloseTo(offset.east);
    expect(back.north).toBeCloseTo(offset.north);
  });
});
