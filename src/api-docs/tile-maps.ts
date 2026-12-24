import { tile, type Tile } from "../sim/tile";
import { ARENA_SIZE, cornerInImage, TILE_SIZE } from "./arena-image";
import { placeLabels } from "./label-rows";

/** A tile the docs name, with its page. */
export interface NamedTile {
  readonly name: string;
  readonly at: Tile;
  readonly url: string;
}

// a square part of the arena's image
interface Crop {
  readonly left: number;
  readonly top: number;
  readonly size: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

const MAP_WIDTH = 360;
const LABEL_WIDTH = 230;
const LABEL_GAP = 10;
const ROW_HEIGHT = 18;
// how far a category's map reaches past its tiles, and the least it shows
const MARGIN_TILES = 3;
const MIN_TILES = 24;
const CLOSE_UP_TILES = 31;
// the corners of both arenas with the void just around it
const ARENA_NORTH_WEST = tile(9, 49);
const ARENA_SOUTH_EAST = tile(52, 12);

/** Returns a map of the tiles with their names and coordinates beside it, each a link to the tile's page. */
export function categoryMap(tiles: readonly NamedTile[], arenaUrl: string): string {
  const corners = tiles.map(({ at }) => cornerInImage(at));
  const [left, right] = extent(corners.map(({ x }) => x));
  const [top, bottom] = extent(corners.map(({ y }) => y));
  const tilesAcross = Math.max(right - left, bottom - top) / TILE_SIZE + 1 + 2 * MARGIN_TILES;
  const middle = { x: (left + right + TILE_SIZE) / 2, y: (top + bottom + TILE_SIZE) / 2 };
  const crop = cropAround(middle, Math.max(tilesAcross, MIN_TILES));
  const isWest = (_: NamedTile, i: number) => corners[i]!.x <= (left + right) / 2;
  const callouts = [
    ...sideCallouts(tiles.filter(isWest), crop, "left"),
    ...sideCallouts(
      tiles.filter((t, i) => !isWest(t, i)),
      crop,
      "right",
    ),
  ];
  const width = MAP_WIDTH + 2 * LABEL_WIDTH;
  return figure(`viewBox="${-LABEL_WIDTH} 0 ${width} ${MAP_WIDTH}"`, [cropped(crop, arenaUrl), ...callouts]);
}

/** Returns a map of the arena around the tile. */
export function closeUpMap(at: Tile, arenaUrl: string): string {
  const corner = cornerInImage(at);
  const crop = cropAround({ x: corner.x + TILE_SIZE / 2, y: corner.y + TILE_SIZE / 2 }, CLOSE_UP_TILES);
  const attributes = `class="close-up" viewBox="0 0 ${MAP_WIDTH} ${MAP_WIDTH}"`;
  return figure(attributes, [cropped(crop, arenaUrl), marker(at, crop)]);
}

// markdown ends an HTML block at a blank line, so there are none
function figure(attributes: string, content: readonly string[]): string {
  return `<div class="tile-map">\n<svg ${attributes}>\n${content.join("\n")}\n</svg>\n</div>`;
}

function cropped({ left, top, size }: Crop, arenaUrl: string): string {
  const image = `<image href="${arenaUrl}" width="${ARENA_SIZE}" height="${ARENA_SIZE}"/>`;
  return `<svg width="${MAP_WIDTH}" height="${MAP_WIDTH}" viewBox="${left} ${top} ${size} ${size}">${image}</svg>`;
}

function sideCallouts(tiles: readonly NamedTile[], crop: Crop, side: "left" | "right"): string[] {
  const sorted = [...tiles].sort((a, b) => b.at.y - a.at.y);
  const middles = sorted.map(({ at }) => middleOnMap(at, crop));
  const rows = placeLabels(
    middles.map(({ y }) => y),
    { height: MAP_WIDTH, rowHeight: ROW_HEIGHT },
  );
  const [edge, gap, anchor] = side === "left" ? [0, -LABEL_GAP, "end"] : [MAP_WIDTH, LABEL_GAP, "start"];
  return sorted.map(({ name, at, url }, i) => {
    const { x, y } = middles[i]!;
    const row = rows[i]!;
    const line = `<path d="M${edge + gap / 2} ${row}L${edge} ${row}L${x} ${y}"/>`;
    const text = `<text x="${edge + gap}" y="${row}" text-anchor="${anchor}">${name} (${at.x}, ${at.y})</text>`;
    return `<a href="${url}">${line}${marker(at, crop)}${text}</a>`;
  });
}

function marker(at: Tile, crop: Crop): string {
  const size = (TILE_SIZE / crop.size) * MAP_WIDTH;
  const { x, y } = middleOnMap(at, crop);
  return `<rect x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"/>`;
}

function middleOnMap(at: Tile, { left, top, size }: Crop): Point {
  const corner = cornerInImage(at);
  const scale = MAP_WIDTH / size;
  return { x: (corner.x + TILE_SIZE / 2 - left) * scale, y: (corner.y + TILE_SIZE / 2 - top) * scale };
}

// the square of tiles around the point, moved to show as little as it can of the void around the arena
function cropAround(middle: Point, tiles: number): Crop {
  const size = tiles * TILE_SIZE;
  const { x, y } = cornerInImage(ARENA_NORTH_WEST);
  const farthest = cornerInImage(ARENA_SOUTH_EAST);
  const inside = (from: number, min: number, max: number) => Math.max(Math.min(from, max + TILE_SIZE - size), min);
  return { left: inside(middle.x - size / 2, x, farthest.x), top: inside(middle.y - size / 2, y, farthest.y), size };
}

function extent(values: readonly number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}
