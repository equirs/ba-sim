import type { CollisionMap } from "../sim/map/collision-map";
import {
  FLOOR,
  FLOOR_DECORATION,
  OBJECT,
  UNLOADED,
  WALL_EAST,
  WALL_NORTH,
  WALL_SOUTH,
  WALL_WEST,
} from "../sim/map/flags";
import type { Tile } from "../sim/tile";
import type { Camera } from "./camera";
import { PALETTE } from "./palette";

/** What the arena needs of a 2D canvas, which the API docs implement to draw it as an SVG. */
export type ArenaContext = Pick<
  CanvasRenderingContext2D,
  "fillStyle" | "strokeStyle" | "lineWidth" | "fillRect" | "strokeRect" | "beginPath" | "moveTo" | "lineTo" | "stroke"
>;

const ZONE_SIZE = 8;

type Segment = readonly [number, number, number, number];

/** The visible columns and rows. */
interface TileRanges {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
}

// wall flag, then the tile edge it is on as [x0, y0, x1, y1] in tile units from the south-west corner
const WALL_EDGES: readonly (readonly [number, Segment])[] = [
  [WALL_NORTH, [0, 1, 1, 1]],
  [WALL_EAST, [1, 0, 1, 1]],
  [WALL_SOUTH, [0, 0, 1, 0]],
  [WALL_WEST, [0, 0, 0, 1]],
];

/** Draws the floor, blocked tiles, walls and tile lines of the visible part of a map, and its 8x8 zone lines if asked. */
export function paintMap(ctx: ArenaContext, camera: Camera, map: CollisionMap, zones: boolean): void {
  const sw = camera.toTile({ x: 0, y: camera.height });
  const ne = camera.toTile({ x: camera.width, y: 0 });
  const xs = range(Math.max(sw.x, 0), Math.min(ne.x, map.size - 1));
  const ys = range(Math.max(sw.y, 0), Math.min(ne.y, map.size - 1));
  const size = camera.tileSize;

  for (const x of xs) {
    for (const y of ys) {
      const corner = camera.toScreen({ x, y: y + 1 });
      ctx.fillStyle = tileColor(map.flagsAt(x, y));
      ctx.fillRect(corner.x, corner.y, size, size);
    }
  }
  paintGrid(ctx, camera, { xs, ys }, zones);
  ctx.strokeStyle = PALETTE.wall;
  ctx.lineWidth = Math.max(size / 10, 2);
  ctx.beginPath();
  for (const x of xs) {
    for (const y of ys) {
      traceWalls(ctx, camera, map, { x, y });
    }
  }
  ctx.stroke();
}

function tileColor(flags: number): string {
  if ((flags & FLOOR) !== 0) {
    return PALETTE.void;
  }
  return (flags & (OBJECT | FLOOR_DECORATION)) !== 0 ? PALETTE.object : PALETTE.floor;
}

function paintGrid(ctx: ArenaContext, camera: Camera, tiles: TileRanges, zones: boolean): void {
  const { xs, ys } = tiles;
  ctx.lineWidth = 1;
  const style = (at: number) => (zones && at % ZONE_SIZE === 0 ? PALETTE.zone : PALETTE.grid);
  for (const x of xs) {
    ctx.strokeStyle = style(x);
    line(ctx, camera, [x, ys[0] ?? 0, x, (ys.at(-1) ?? 0) + 1]);
  }
  for (const y of ys) {
    ctx.strokeStyle = style(y);
    line(ctx, camera, [xs[0] ?? 0, y, (xs.at(-1) ?? 0) + 1, y]);
  }
}

function traceWalls(ctx: ArenaContext, camera: Camera, map: CollisionMap, { x, y }: Tile): void {
  const flags = map.flagsAt(x, y);
  if (flags === UNLOADED) {
    return;
  }
  for (const [flag, [x0, y0, x1, y1]] of WALL_EDGES) {
    if ((flags & flag) !== 0) {
      const from = camera.toScreen({ x: x + x0, y: y + y0 });
      const to = camera.toScreen({ x: x + x1, y: y + y1 });
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
  }
}

function line(ctx: ArenaContext, camera: Camera, [x0, y0, x1, y1]: Segment): void {
  const from = camera.toScreen({ x: x0, y: y0 });
  const to = camera.toScreen({ x: x1, y: y1 });
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);
}
