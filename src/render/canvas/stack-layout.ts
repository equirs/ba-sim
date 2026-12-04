import type { Tile } from "../../sim/tile";

export interface StackSlot {
  /** Position in the stack, from 0. */
  readonly index: number;
  readonly size: number;
}

/** Returns each item's place among the items sharing its tile, so stacked NPCs can be drawn side by side. */
export function stackSlots<T>(items: readonly T[], tileOf: (item: T) => Tile): Map<T, StackSlot> {
  const byTile = new Map<string, T[]>();
  for (const item of items) {
    const { x, y } = tileOf(item);
    const key = `${x},${y}`;
    byTile.set(key, [...(byTile.get(key) ?? []), item]);
  }
  const slots = new Map<T, StackSlot>();
  for (const stack of byTile.values()) {
    stack.forEach((item, index) => slots.set(item, { index, size: stack.length }));
  }
  return slots;
}

/** Returns the horizontal offset, in tiles, that spreads a stack evenly across its tile. */
export function stackOffset({ index, size }: StackSlot): number {
  return size === 1 ? 0 : (index - (size - 1) / 2) * (0.7 / size);
}
