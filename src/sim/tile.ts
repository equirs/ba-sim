/** A tile in region-local coordinates, with y increasing to the north. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

export function tile(x: number, y: number): Tile {
  return { x, y };
}

export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Returns the number of king moves between two tiles. */
export function chebyshev(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
