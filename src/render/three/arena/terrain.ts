import { Plane, Vector3, type Ray } from "three";
import type { Tile } from "../../../sim/tile";
import type { Point } from "../../camera";
import { toWorld } from "../coordinates";

const FINE = 128;
const REGION_SIZE = 64;
// a tile with this setting on the plane above is a bridge: the client draws and stands players on the plane above
const BRIDGE = 2;
// world units between ray samples when picking a tile, and how far a ray can reach
const RAY_STEP = 0.25;
const RAY_REACH = 200;
const REFINE_STEPS = 8;

/** The terrain dev/cache-export wrote for a region, in fine units (128 a tile) where lower heights are higher up. */
export interface TerrainExport {
  readonly region: number;
  /** Corner heights by plane, x and y, 65 a side so the last tiles have north and east corners. */
  readonly heights: readonly (readonly (readonly number[])[])[];
  /** Tile settings by plane, x and y. */
  readonly settings: readonly (readonly (readonly number[])[])[];
}

/** A region's ground heights in world units, interpolated as the client does. */
export class Terrain {
  static readonly FLAT = new Terrain(null);

  private constructor(private readonly data: TerrainExport | null) {}

  static of(data: TerrainExport): Terrain {
    return new Terrain(data);
  }

  /** Returns the ground height under a point, reading bridges from the plane above as the client does. */
  heightAt({ x, y }: Point): number {
    const tile = { x: Math.floor(x), y: Math.floor(y) };
    if (this.data === null || !inRegion(tile)) {
      return 0;
    }
    const heights = this.data.heights[this.planeOf(tile)]!;
    const [fx, fy] = [(x - tile.x) * FINE, (y - tile.y) * FINE];
    const south = mix(heights[tile.x]![tile.y]!, heights[tile.x + 1]![tile.y]!, fx);
    const north = mix(heights[tile.x]![tile.y + 1]!, heights[tile.x + 1]![tile.y + 1]!, fx);
    return -mix(south, north, fy) / FINE;
  }

  /**
   * Returns the south-west, south-east, north-east and north-west corners of an area on the ground. The center tile
   * picks the plane for every corner, as in RuneLite, so an area beside a platform stays flat.
   */
  corners(tile: Tile, width = 1, height = 1): [Vector3, Vector3, Vector3, Vector3] {
    const center = { x: tile.x + Math.floor(width / 2), y: tile.y + Math.floor(height / 2) };
    const heights = this.data !== null && inRegion(center) ? this.data.heights[this.planeOf(center)]! : null;
    const corner = (dx: number, dy: number) => {
      const point = { x: tile.x + dx, y: tile.y + dy };
      return toWorld(point, -(heights?.[point.x]?.[point.y] ?? 0) / FINE);
    };
    return [corner(0, 0), corner(width, 0), corner(width, height), corner(0, height)];
  }

  /** Returns the world position of a point on the ground, raised by the lift. */
  at(point: Point, lift = 0): Vector3 {
    return toWorld(point, this.heightAt(point) + lift);
  }

  tileCenter(tile: Tile, lift = 0): Vector3 {
    return this.at({ x: tile.x + 0.5, y: tile.y + 0.5 }, lift);
  }

  /**
   * Returns a clipping plane just under the tile's lowest corner. It hides a model's underground parts, which the
   * client's later-drawn nearer tiles cover.
   */
  undergroundClip(tile: Tile): Plane {
    const lowest = Math.min(...this.corners(tile).map((corner) => corner.y));
    return new Plane(new Vector3(0, 1, 0), 1 / FINE - lowest);
  }

  /** Returns where the ray first meets the ground, if it does within reach. */
  intersect(ray: Ray): Vector3 | null {
    const above = (distance: number) => {
      const point = ray.at(distance, new Vector3());
      return point.y > this.heightAt({ x: point.x, y: -point.z });
    };
    for (let far = RAY_STEP; far <= RAY_REACH; far += RAY_STEP) {
      if (!above(far)) {
        let near = far - RAY_STEP;
        let hit = far;
        for (let i = 0; i < REFINE_STEPS; i++) {
          const middle = (near + hit) / 2;
          [near, hit] = above(middle) ? [middle, hit] : [near, middle];
        }
        return ray.at(hit, new Vector3());
      }
    }
    return null;
  }

  private planeOf(tile: Tile): number {
    return (this.data!.settings[1]![tile.x]![tile.y]! & BRIDGE) === BRIDGE ? 1 : 0;
  }
}

/** Loads the terrain dev/cache-export wrote, on the dev server only, since it comes from the game cache. */
export async function loadTerrains(regions: readonly number[]): Promise<Map<number, Terrain>> {
  const terrains = new Map<number, Terrain>();
  if (!import.meta.env.DEV) {
    return terrains;
  }
  await Promise.all(
    regions.map(async (region) => {
      try {
        const response = await fetch(`dev/cache-models/terrain-${region}.json`);
        if (response.ok) {
          terrains.set(region, Terrain.of((await response.json()) as TerrainExport));
        }
      } catch {
        // no terrain for this region: the view draws it flat
      }
    }),
  );
  return terrains;
}

function inRegion({ x, y }: Tile): boolean {
  return x >= 0 && y >= 0 && x < REGION_SIZE && y < REGION_SIZE;
}

// a blend of two heights, a fine offset of the way from the first to the second
function mix(from: number, to: number, offset: number): number {
  return (from * (FINE - offset) + to * offset) / FINE;
}
