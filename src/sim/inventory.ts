import type { Command } from "./commands";
import type { ItemKind } from "./items";

export const INVENTORY_SIZE = 28;

/** An OSRS inventory where every item takes one slot. */
export class Inventory {
  private readonly items: (ItemKind | null)[] = new Array<ItemKind | null>(INVENTORY_SIZE).fill(null);

  get slots(): readonly (ItemKind | null)[] {
    return this.items;
  }

  get freeSlots(): number {
    return this.items.filter((item) => item === null).length;
  }

  count(kind: ItemKind): number {
    return this.items.filter((item) => item === kind).length;
  }

  /** Puts the item in the first free slot. Returns false when the inventory is full. */
  add(kind: ItemKind): boolean {
    const slot = this.items.indexOf(null);
    if (slot === -1) {
      return false;
    }
    this.items[slot] = kind;
    return true;
  }

  /** Empties the slot and returns what was in it. */
  takeFrom(slot: number): ItemKind | null {
    const item = this.items[slot] ?? null;
    this.items[slot] = null;
    return item;
  }

  /** Swaps two slots' items, as dragging one item onto another slot does. */
  swap(from: number, to: number): void {
    [this.items[from], this.items[to]] = [this.items[to] ?? null, this.items[from] ?? null];
  }

  /** Removes the first item of the given kind, as server scripts delete items. Returns false when there is none. */
  remove(kind: ItemKind): boolean {
    const slot = this.items.indexOf(kind);
    if (slot === -1) {
      return false;
    }
    this.items[slot] = null;
    return true;
  }
}

/** Returns the slots with the commands' swaps made, as the client shows a drag before the server applies it. */
export function withSwaps(slots: readonly (ItemKind | null)[], commands: readonly Command[]): (ItemKind | null)[] {
  const shown = [...slots];
  for (const command of commands) {
    if (command.type === "swap") {
      [shown[command.from], shown[command.to]] = [shown[command.to] ?? null, shown[command.from] ?? null];
    }
  }
  return shown;
}
