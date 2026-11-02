import { tile } from "./scripting/module/core/tile";

/** A tile in region-local coordinates, with y increasing to the north. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

export { chebyshev, sameTile, tile } from "./scripting/module/core/tile";

/** A rectangle of tiles, including both corners. */
export interface Area {
  readonly min: Tile;
  readonly max: Tile;
}

export function area(minX: number, minY: number, maxX: number, maxY: number): Area {
  return { min: tile(minX, minY), max: tile(maxX, maxY) };
}

export function inArea(a: Area, t: Tile): boolean {
  return t.x >= a.min.x && t.x <= a.max.x && t.y >= a.min.y && t.y <= a.max.y;
}
