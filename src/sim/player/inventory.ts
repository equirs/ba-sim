import { isStackable, type ItemKind } from "../items/items";

export const INVENTORY_SIZE = 28;

/** An OSRS inventory where every item takes one slot, except stackable ones, which share a slot per kind. */
export class Inventory {
  private readonly items: (ItemKind | null)[] = new Array<ItemKind | null>(INVENTORY_SIZE).fill(null);
  private readonly quantities: number[] = new Array<number>(INVENTORY_SIZE).fill(0);

  get slots(): readonly (ItemKind | null)[] {
    return this.items;
  }

  get freeSlots(): number {
    return this.items.filter((item) => item === null).length;
  }

  /** Returns how many of the kind the inventory holds, counting each stack's quantity. */
  count(kind: ItemKind): number {
    return this.items.reduce((sum, item, slot) => sum + (item === kind ? this.quantities[slot]! : 0), 0);
  }

  /** Returns how many items the slot's stack holds, or 0 when it is empty. */
  quantityAt(slot: number): number {
    return this.quantities[slot] ?? 0;
  }

  /**
   * Puts the item in the first free slot, or on the slot of its stack if it stacks. Returns false when the inventory is
   * full.
   */
  add(kind: ItemKind, quantity = 1): boolean {
    const stack = isStackable(kind) ? this.items.indexOf(kind) : -1;
    const slot = stack === -1 ? this.items.indexOf(null) : stack;
    if (slot === -1) {
      return false;
    }
    this.put(slot, kind, this.quantityAt(slot) + quantity);
    return true;
  }

  /** Fills the slot with the item, replacing what was there. */
  put(slot: number, kind: ItemKind, quantity = 1): void {
    this.items[slot] = kind;
    this.quantities[slot] = quantity;
  }

  /** Empties the slot and returns what was in it. */
  takeFrom(slot: number): ItemKind | null {
    const item = this.items[slot] ?? null;
    this.items[slot] = null;
    this.quantities[slot] = 0;
    return item;
  }

  /** Swaps two slots' items, as dragging one item onto another slot does. */
  swap(from: number, to: number): void {
    [this.items[from], this.items[to]] = [this.items[to] ?? null, this.items[from] ?? null];
    [this.quantities[from], this.quantities[to]] = [this.quantities[to] ?? 0, this.quantities[from] ?? 0];
  }

  /** Removes the first item of the given kind, as server scripts delete items. Returns false when there is none. */
  remove(kind: ItemKind): boolean {
    const slot = this.items.indexOf(kind);
    if (slot === -1) {
      return false;
    }
    this.takeFrom(slot);
    return true;
  }
}
