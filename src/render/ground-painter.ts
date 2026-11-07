import type { GroundItem } from "../sim/ground-items";
import { isEgg, type ItemKind } from "../sim/items";
import type { Tile } from "../sim/tile";
import type { Camera } from "./camera";
import { eggLabels, groundStacks, QUARTERS, type EggLabel, type GroundStack } from "./ground-stacks";
import { ITEM_COLORS, PALETTE } from "./palette";

const EGG_LABEL_SIZE = 0.5;

/** Draws ground items as a colored square per kind with its count. Food is outlined by quality when asked. */
export function paintGroundItems(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  items: readonly GroundItem[],
  showQuality: boolean,
): void {
  for (const stack of groundStacks(items)) {
    paintStack(ctx, camera, stack, showQuality ? stack.quality : null);
  }
  eggLabels(items).forEach((label) => paintEggLabel(ctx, camera, label));
}

// a small line along the tile's top edge, each count in its egg's color
export function paintEggLabel(ctx: CanvasRenderingContext2D, camera: Camera, { tile, runs }: EggLabel): void {
  const corner = camera.tileCorner(tile);
  ctx.font = `${Math.floor(camera.tileSize * EGG_LABEL_SIZE)}px system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const width = runs.reduce((sum, { text }) => sum + ctx.measureText(text).width, 0);
  let x = corner.x + (camera.tileSize - width) / 2;
  ctx.fillStyle = PALETTE.eggLabelBack;
  ctx.fillRect(x - 1, corner.y, width + 2, camera.tileSize * EGG_LABEL_SIZE + 1);
  for (const { text, color } of runs) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, corner.y);
    x += ctx.measureText(text).width;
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
  outline: string | null,
): void {
  const { x: left, y: top, size } = stackSquare(camera, tile, kind);
  ctx.fillStyle = ITEM_COLORS[kind];
  ctx.fillRect(left, top, size, size);
  if (outline !== null) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, size, size);
  }
  if (count > 1 && size >= 8 && !isEgg(kind)) {
    ctx.fillStyle = PALETTE.label;
    ctx.font = `${Math.floor(size * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(count), left + size / 2, top + size / 2 + 1);
  }
}
