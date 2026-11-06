import type { GroundItem } from "../sim/ground-items";
import { isFood, type ItemKind } from "../sim/items";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";

// each kind's quarter of the tile as [column, row] from the north-west, so a stack of mixed food stays readable
export const QUARTERS: Record<ItemKind, readonly [number, number]> = {
  crackers: [0, 0],
  tofu: [1, 0],
  worms: [0, 1],
  "poisoned-tofu": [1, 0],
  "poisoned-worms": [0, 1],
  "poisoned-meat": [0, 0],
  "healer-horn": [1, 1],
  "red-egg": [1, 1],
  "green-egg": [1, 1],
  "blue-egg": [1, 1],
  vial: [1, 1],
  logs: [1, 1],
  hammer: [1, 1],
  horn: [1, 1],
};

export interface GroundStack {
  readonly kind: ItemKind;
  readonly tile: Tile;
  readonly count: number;
  /** The outline color for the food's quality, or null for items that aren't food. */
  readonly quality: string | null;
}

/** Groups ground items by tile and kind. */
export function groundStacks(items: readonly GroundItem[]): GroundStack[] {
  const stacks = new Map<string, GroundItem[]>();
  for (const item of items) {
    const key = `${item.tile.x},${item.tile.y},${item.kind}`;
    stacks.set(key, [...(stacks.get(key) ?? []), item]);
  }
  return [...stacks.values()].map((stack) => {
    const { kind, tile } = stack[0]!;
    return { kind, tile, count: stack.length, quality: qualityColor(stack) };
  });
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
