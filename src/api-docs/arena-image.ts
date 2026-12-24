import { arenaLayout, EAST_TRAP, WEST_TRAP } from "../sim/arena-layout";
import { arenaMap } from "../sim/map/arenas";
import type { Tile } from "../sim/tile";
import { Trap } from "../sim/wave/trap";
import { Camera } from "../render/camera";
import { paintObjects } from "../render/canvas/object-painter";
import { paintMap } from "../render/map-painter";
import { SvgContext } from "./svg-context";

/** An arena by a wave that uses it: 1 for waves 1-9. */
export type ArenaWave = 1 | 10;
export const ARENA_WAVES: readonly ArenaWave[] = [1, 10];

// both arenas are one map region
const REGION_SIZE = arenaMap(1).size;

/** The size of a tile in the arena's image. */
export const TILE_SIZE = 16;
/** The width and height of the arena's image. */
export const ARENA_SIZE = REGION_SIZE * TILE_SIZE;

/** Returns the wave's arena as an SVG, drawn as in the 2D view. */
export function arenaImage(wave: ArenaWave): string {
  const camera = new Camera(TILE_SIZE);
  camera.width = camera.height = ARENA_SIZE;
  camera.center = { x: REGION_SIZE / 2, y: REGION_SIZE / 2 };
  const ctx = new SvgContext();
  paintMap(ctx, camera, arenaMap(wave), false);
  paintObjects(ctx, camera, {
    layout: arenaLayout(wave),
    traps: { east: new Trap("East trap", EAST_TRAP), west: new Trap("West trap", WEST_TRAP) },
  });
  const size = `width="${ARENA_SIZE}" height="${ARENA_SIZE}" viewBox="0 0 ${ARENA_SIZE} ${ARENA_SIZE}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} shape-rendering="crispEdges">\n${ctx}\n</svg>\n`;
}

/** Returns the top-left corner of the tile in the arena's image. */
export function cornerInImage({ x, y }: Tile): { readonly x: number; readonly y: number } {
  return { x: x * TILE_SIZE, y: (REGION_SIZE - 1 - y) * TILE_SIZE };
}
