import type { Tile } from "../sim/tile";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const MIN_TILE_SIZE = 10;
const MAX_TILE_SIZE = 64;

/** Maps world coordinates to canvas pixels. World y points north, so it is flipped on screen. */
export class Camera {
  /** The world point at the middle of the viewport. */
  center: Point = { x: 0, y: 0 };
  /** The world point the view stays on while panned, or null to follow. */
  held: Point | null = null;
  width = 0;
  height = 0;

  constructor(public tileSize = 28) {}

  toScreen(world: Point): Point {
    return {
      x: this.width / 2 + (world.x - this.center.x) * this.tileSize,
      y: this.height / 2 - (world.y - this.center.y) * this.tileSize,
    };
  }

  /** Returns the screen position of a tile's top-left (north-west) corner. */
  tileCorner(t: Tile): Point {
    return this.toScreen({ x: t.x, y: t.y + 1 });
  }

  toTile(screen: Point): Tile {
    return {
      x: Math.floor(this.center.x + (screen.x - this.width / 2) / this.tileSize),
      y: Math.floor(this.center.y - (screen.y - this.height / 2) / this.tileSize),
    };
  }

  /** Centers the view on the point, unless it is panned. */
  follow(point: Point): void {
    this.center = this.held ?? point;
  }

  /** Pans so the map moves with a pointer drag of the given pixels, holding the view there. */
  pan(dx: number, dy: number): void {
    const from = this.held ?? this.center;
    this.held = { x: from.x - dx / this.tileSize, y: from.y + dy / this.tileSize };
    this.center = this.held;
  }

  zoom(factor: number): void {
    this.tileSize = Math.min(Math.max(this.tileSize * factor, MIN_TILE_SIZE), MAX_TILE_SIZE);
  }
}
