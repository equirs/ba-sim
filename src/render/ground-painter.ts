import type { GroundItem } from "../sim/ground-items";
import type { ItemKind } from "../sim/items";
import type { Tile } from "../sim/tile";
import type { Camera } from "./camera";
import { groundStacks, QUARTERS, type GroundStack } from "./ground-stacks";
import { ITEM_COLORS, PALETTE } from "./palette";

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
  if (count > 1 && size >= 8) {
    ctx.fillStyle = PALETTE.label;
    ctx.font = `${Math.floor(size * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(count), left + size / 2, top + size / 2 + 1);
  }
}
