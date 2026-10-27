import type { GroundItem } from "../sim/ground-items";
import { isFood, type ItemKind } from "../sim/items";
import type { Camera } from "./camera";
import { ITEM_COLORS, PALETTE } from "./palette";

// each kind's quarter of the tile as [column, row], so a stack of mixed food stays readable
const QUARTERS: Record<ItemKind, readonly [number, number]> = {
  crackers: [0, 0],
  tofu: [1, 0],
  worms: [0, 1],
  logs: [1, 1],
  hammer: [1, 1],
  horn: [1, 1],
};

/** Draws ground items as a colored square per kind with its count. Food is outlined by quality when asked. */
export function paintGroundItems(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  items: readonly GroundItem[],
  showQuality: boolean,
): void {
  for (const stack of stacksByTileAndKind(items)) {
    paintStack(ctx, camera, stack, showQuality ? qualityColor(stack) : null);
  }
}

function paintStack(ctx: CanvasRenderingContext2D, camera: Camera, stack: readonly GroundItem[], outline: string | null): void {
  const { kind, tile } = stack[0]!;
  const [column, row] = QUARTERS[kind];
  const half = camera.tileSize / 2;
  const corner = camera.tileCorner(tile);
  const left = corner.x + column * half + 2;
  const top = corner.y + row * half + 2;
  const size = half - 4;
  ctx.fillStyle = ITEM_COLORS[kind];
  ctx.fillRect(left, top, size, size);
  if (outline !== null) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, size, size);
  }
  if (stack.length > 1 && size >= 8) {
    ctx.fillStyle = PALETTE.label;
    ctx.font = `${Math.floor(size * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(stack.length), left + size / 2, top + size / 2 + 1);
  }
}

function qualityColor(stack: readonly GroundItem[]): string | null {
  if (!isFood(stack[0]!.kind)) {
    return null;
  }
  const good = stack.filter((item) => item.good).length;
  if (good === stack.length) {
    return PALETTE.goodFood;
  }
  return good === 0 ? PALETTE.badFood : PALETTE.mixedFood;
}

function stacksByTileAndKind(items: readonly GroundItem[]): GroundItem[][] {
  const stacks = new Map<string, GroundItem[]>();
  for (const item of items) {
    const key = `${item.tile.x},${item.tile.y},${item.kind}`;
    stacks.set(key, [...(stacks.get(key) ?? []), item]);
  }
  return [...stacks.values()];
}
