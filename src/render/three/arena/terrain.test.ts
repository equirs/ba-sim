import { Ray, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Terrain, type TerrainExport } from "./terrain";

const SIZE = 65;
const BRIDGE = 2;

// a region whose plane 0 corners are at the given fine heights, with plane 1 a tile higher and an optional bridge tile
function terrain(height: (x: number, y: number) => number, bridge?: { x: number; y: number }): Terrain {
  const plane = (lift: number) =>
    Array.from({ length: SIZE }, (_, x) => Array.from({ length: SIZE }, (_, y) => height(x, y) - lift));
  const settings = [0, 1, 2, 3].map((z) =>
    Array.from({ length: SIZE - 1 }, (_, x) =>
      Array.from({ length: SIZE - 1 }, (_, y) => (z === 1 && x === bridge?.x && y === bridge.y ? BRIDGE : 0)),
    ),
  );
  const data: TerrainExport = { region: 7509, heights: [plane(0), plane(128), plane(256), plane(384)], settings };
  return Terrain.of(data);
}

describe("terrain", () => {
  it("turns fine heights, where lower is higher up, into world units", () => {
    expect(terrain(() => -256).heightAt({ x: 10.5, y: 10.5 })).toBe(2);
  });

  it("blends a tile's corner heights across it", () => {
    // a slope rising a tile for each tile east
    const slope = terrain((x) => -128 * x);
    expect(slope.heightAt({ x: 3, y: 7.5 })).toBe(3);
    expect(slope.heightAt({ x: 3.25, y: 7.5 })).toBe(3.25);
  });

  it("stands on the plane above on bridge tiles", () => {
    const bridged = terrain(() => 0, { x: 20, y: 32 });
    expect(bridged.heightAt({ x: 20.5, y: 32.5 })).toBe(1);
    expect(bridged.corners({ x: 20, y: 32 }).map((corner) => corner.y)).toEqual([1, 1, 1, 1]);
    expect(bridged.heightAt({ x: 21.5, y: 32.5 })).toBeCloseTo(0);
  });

  it("keeps every corner of an area on its center tile's plane", () => {
    const bridged = terrain(() => 0, { x: 20, y: 32 });
    const heights = (x: number, y: number, size?: number) =>
      bridged.corners({ x, y }, size, size).map((corner) => corner.y + 0);
    expect(heights(20, 31)).toEqual([0, 0, 0, 0]);
    expect(heights(19, 32)).toEqual([0, 0, 0, 0]);
    expect(heights(19, 31, 3)).toEqual([1, 1, 1, 1]);
  });

  it("stands actors on the highest ground under their footprint", () => {
    const slope = terrain((x) => -128 * x);
    expect(slope.underActor({ x: 3.5, y: 7.5 }).y).toBeCloseTo(3.5 + 25 / 128);
    expect(slope.underActor({ x: 3.5, y: 7.5 }, 1).y).toBeCloseTo(4.5 + 25 / 128);
  });

  it("stands actors on the floor's triangles, and focuses the camera on blended corners", () => {
    // only the north-east corner of tile (3, 7) is raised, by a tile
    const corner = terrain((x, y) => (x === 4 && y === 8 ? -128 : 0));
    const reach = 25 / 128;
    expect(corner.underActor({ x: 3.5, y: 7.5 }).y).toBeCloseTo(2 * reach);
    expect(corner.cameraFocus({ x: 3.5, y: 7.5 }, 0).y).toBeCloseTo((0.5 + reach) ** 2);
  });

  it("clips models just under a tile's lowest corner", () => {
    const clip = terrain((x) => -128 * x).undergroundClip({ x: 3, y: 7 });
    expect(clip.distanceToPoint(new Vector3(3.5, 2.995, -7.5))).toBeGreaterThan(0);
    expect(clip.distanceToPoint(new Vector3(3.5, 2.9, -7.5))).toBeLessThan(0);
  });

  it("finds where a ray from above meets raised ground", () => {
    const raised = terrain(() => -384);
    const ray = new Ray(new Vector3(10.5, 20, -10.5), new Vector3(0, -1, 0));
    expect(raised.intersect(ray)?.y).toBeCloseTo(3, 2);
  });

  it("misses when the ray points away from the ground", () => {
    expect(Terrain.FLAT.intersect(new Ray(new Vector3(0, 5, 0), new Vector3(0, 1, 0)))).toBeNull();
  });
});
