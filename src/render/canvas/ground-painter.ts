import type { GroundItem } from "../../sim/items/ground-items";
import { isEgg, isFood, type ItemKind } from "../../sim/items/items";
import type { Tile } from "../../sim/tile";
import type { Camera } from "../camera";
import type { CountLabel, TileLabels } from "../motion/count-labels";
import { groundStacks, QUARTERS, type GroundStack } from "../motion/ground-stacks";
import { ITEM_COLORS, PALETTE } from "../palette";

const EGG_LABEL_SIZE = 0.5;
// between the counts of a label, in tiles
const COUNT_GAP = 0.07;

/** Draws ground items as a colored square per kind with its count, then the tile labels. */
export function paintGroundItems(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  items: readonly GroundItem[],
  tiles: TileLabels,
): void {
  for (const stack of groundStacks(items)) {
    paintStack(ctx, camera, stack, !(tiles.foodLabeled && isFood(stack.kind)));
  }
  tiles.labels.forEach((label) => paintCountLabel(ctx, camera, label));
}

// a small line along the tile's top edge, each count in its own color
export function paintCountLabel(ctx: CanvasRenderingContext2D, camera: Camera, { tile, runs }: CountLabel): void {
  const corner = camera.tileCorner(tile);
  ctx.font = `${Math.floor(camera.tileSize * EGG_LABEL_SIZE)}px system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const gap = camera.tileSize * COUNT_GAP;
  const width = runs.reduce((sum, { text }) => sum + ctx.measureText(text).width, gap * (runs.length - 1));
  let x = corner.x + (camera.tileSize - width) / 2;
  ctx.fillStyle = PALETTE.eggLabelBack;
  ctx.fillRect(x - 1, corner.y, width + 2, camera.tileSize * EGG_LABEL_SIZE + 1);
  for (const { text, color } of runs) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, corner.y);
    x += ctx.measureText(text).width + gap;
  }
}

/** Returns the square a kind of item draws in on its tile. */
export function stackSquare(camera: Camera, tile: Tile, kind: ItemKind): { x: number; y: number; size: number } {
  const [column, row] = QUARTERS[kind];
  const half = camera.tileSize / 2;
  const corner = camera.tileCorner(tile);
  return { x: corner.x + column * half + 2, y: corner.y + row * half + 2, size: half - 4 };
}

function paintStack(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  { kind, tile, count }: GroundStack,
  counted: boolean,
): void {
  const { x: left, y: top, size } = stackSquare(camera, tile, kind);
  ctx.fillStyle = ITEM_COLORS[kind];
  ctx.fillRect(left, top, size, size);
  if (counted && count > 1 && size >= 8 && !isEgg(kind)) {
    ctx.fillStyle = PALETTE.label;
    ctx.font = `${Math.floor(size * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(count), left + size / 2, top + size / 2 + 1);
  }
}
