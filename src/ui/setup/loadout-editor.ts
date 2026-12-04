import {
  allowsCopies,
  loadoutItems,
  requiredItems,
  type AttackerLoadout,
  type LoadoutSeat,
} from "../../sim/player/attacker-loadout";
import { clashingSlot, GEAR, type EquipmentSlot } from "../../sim/combat/gear";
import { isGear, type GearKind, type ItemKind } from "../../sim/items/items";

/**
 * Where an item in the loadout window sits: the window's item list (with no item off the list's icons), an inventory
 * slot or a worn slot.
 */
export type LoadoutPlace =
  | { readonly kind: "list"; readonly item: ItemKind | null }
  | { readonly kind: "inventory"; readonly slot: number }
  | { readonly kind: "worn"; readonly slot: EquipmentSlot };

/**
 * A working copy of an attacker seat's loadout, which the window changes item by item. Items come from the window's
 * list, which takes them back to remove them. An item added from the list moves any copy already in the loadout, but
 * potions, and the seat's required items can move but never leave.
 */
export class LoadoutEditor {
  readonly items: readonly ItemKind[];
  private readonly required: ReadonlySet<ItemKind>;
  private readonly worn = new Map<EquipmentSlot, GearKind>();
  private readonly slots: (ItemKind | null)[] = [];

  constructor(
    readonly seat: LoadoutSeat,
    loadout: AttackerLoadout,
  ) {
    this.items = loadoutItems(seat);
    this.required = new Set(requiredItems(seat));
    this.reset(loadout);
  }

  /** Replaces the whole loadout, e.g. with the seat's default. */
  reset({ worn, inventory }: AttackerLoadout): void {
    this.worn.clear();
    worn.forEach((kind) => this.worn.set(GEAR[kind].slot, kind));
    this.slots.splice(0, this.slots.length, ...inventory);
  }

  /** The loadout as it stands. */
  get loadout(): AttackerLoadout {
    return { worn: [...this.worn.values()], inventory: [...this.slots] };
  }

  /** Returns the item at the place, if any. */
  itemAt(place: LoadoutPlace): ItemKind | null {
    switch (place.kind) {
      case "list":
        return place.item;
      case "inventory":
        return this.slots[place.slot] ?? null;
      default:
        return this.worn.get(place.slot) ?? null;
    }
  }

  /**
   * Moves an item from one place to another, as a drag does. Gear dropped on any worn slot is worn in its own. A move
   * the items can't make changes nothing.
   */
  move(from: LoadoutPlace, to: LoadoutPlace): void {
    const item = this.itemAt(from);
    if (item === null || (to.kind === "list" && this.required.has(item))) {
      return;
    }
    if (to.kind === "list") {
      this.clear(from);
    } else if (to.kind === "worn") {
      this.wear(item, from);
    } else if (from.kind === "list") {
      this.put(to.slot, item);
    } else if (from.kind === "inventory") {
      this.swap(from.slot, to.slot);
    } else {
      this.unwear(from.slot, to.slot);
    }
  }

  /**
   * Clicks an item: one in the list goes in the first free slot unless the loadout already holds it, gear in the
   * inventory is worn, and worn gear goes back in the inventory, as Wield and Remove do.
   */
  click(place: LoadoutPlace): void {
    const free = this.slots.indexOf(null);
    if (place.kind === "list") {
      const item = place.item;
      const held = item !== null && (this.slots.includes(item) || [...this.worn.values()].includes(item as GearKind));
      if (item !== null && free !== -1 && (allowsCopies(item) || !held)) {
        this.slots[free] = item;
      }
    } else if (place.kind === "inventory") {
      const item = this.itemAt(place);
      if (item !== null) {
        this.wear(item, place);
      }
    } else if (free !== -1) {
      this.move(place, { kind: "inventory", slot: free });
    }
  }

  // wears gear in its own slot, as Wield does: the gear it replaces goes to the inventory slot it came from, and a
  // two-handed clash's other gear goes to a free slot, without which nothing changes
  private wear(item: ItemKind, from: LoadoutPlace): void {
    if (!isGear(item) || from.kind === "worn") {
      return;
    }
    const { own, other, clashing } = this.replacedBy(item);
    const toFree = from.kind === "inventory" && own === null ? null : other;
    if (toFree !== null && !this.slots.includes(null)) {
      return;
    }
    if (from.kind === "list") {
      this.dropCopies(item);
    }
    if (clashing !== null) {
      this.worn.delete(clashing);
    }
    this.worn.set(GEAR[item].slot, item);
    if (from.kind === "inventory") {
      this.slots[from.slot] = own ?? other;
    }
    if (toFree !== null) {
      this.slots[this.slots.indexOf(null)] = toFree;
    }
  }

  // the gear in the item's own slot, and the gear a two-handed clash takes off
  private replacedBy(item: GearKind): { own: GearKind | null; other: GearKind | null; clashing: EquipmentSlot | null } {
    const clashing = clashingSlot(item, this.worn.get("weapon") ?? null);
    const other = clashing === null ? null : (this.worn.get(clashing) ?? null);
    return { own: this.worn.get(GEAR[item].slot) ?? null, other, clashing };
  }

  // puts an item from the list in the slot, unless a required item holds it
  private put(slot: number, item: ItemKind): void {
    const there = this.slots[slot] ?? null;
    if (there === null || !this.required.has(there)) {
      this.dropCopies(item);
      this.slots[slot] = item;
    }
  }

  // takes out the copies of an item about to be added, unless the loadout can hold several
  private dropCopies(item: ItemKind): void {
    if (allowsCopies(item)) {
      return;
    }
    this.slots.forEach((kind, slot) => kind === item && (this.slots[slot] = null));
    [...this.worn].filter(([, kind]) => kind === item).forEach(([slot]) => this.worn.delete(slot));
  }

  private swap(from: number, to: number): void {
    [this.slots[from], this.slots[to]] = [this.slots[to] ?? null, this.slots[from] ?? null];
  }

  // takes worn gear into an empty slot, or swaps it with gear for the same slot
  private unwear(slot: EquipmentSlot, to: number): void {
    const there = this.slots[to] ?? null;
    if (there !== null && !(isGear(there) && GEAR[there].slot === slot)) {
      return;
    }
    const worn = this.worn.get(slot)!;
    if (there === null) {
      this.worn.delete(slot);
    } else {
      this.worn.set(slot, there);
    }
    this.slots[to] = worn;
  }

  private clear(place: LoadoutPlace): void {
    if (place.kind === "inventory") {
      this.slots[place.slot] = null;
    } else if (place.kind === "worn") {
      this.worn.delete(place.slot);
    }
  }
}
