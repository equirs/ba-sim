import { describe, expect, it } from "vitest";
import { fromMinimap, toMinimap, zoomedBy, withinEdge } from "./minimap";
import { compassOptions } from "./compass";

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

describe("minimap zoom", () => {
  it("zooms in a quarter pixel per tile for each notch up, within 2 and 8", () => {
    expect(zoomedBy(4, -1)).toBe(4.25);
    expect(zoomedBy(4, 3)).toBe(3.25);
    expect(zoomedBy(7.9, -4)).toBe(8);
    expect(zoomedBy(2.1, 4)).toBe(2);
  });
});

describe("compass", () => {
  it("looks each way in the client's order, North first", () => {
    const yaws: number[] = [];
    const options = compassOptions((yaw) => yaws.push(yaw));
    options.forEach((option) => option.act?.());
    expect(options.map(({ action }) => action)).toEqual(["Look North", "Look East", "Look South", "Look West"]);
    expect(yaws).toEqual([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]);
  });
});

describe("withinEdge", () => {
  it("keeps a place on the map", () => {
    expect(withinEdge({ right: 30, up: 40 })).toEqual({ right: 30, down: -40, beyond: null });
  });

  it("pulls a place beyond the map to its edge, with the way there", () => {
    const south = withinEdge({ right: 0, up: -200 });
    expect(south.right).toBeCloseTo(0);
    expect(south.down).toBeGreaterThan(50);
    expect(south.down).toBeLessThan(76);
    expect(south.beyond).toBe(90);
  });
});
