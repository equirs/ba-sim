import type { ItemKind } from "../sim/items";
import type { MenuOption } from "./menu-options";

/** The inventory item chosen with Use, which the next click uses or cancels. */
export class ItemSelection {
  current: { readonly slot: number; readonly item: ItemKind } | null = null;

  get slot(): number | null {
    return this.current?.slot ?? null;
  }

  /** Selects the item an option uses, or clears the selection for any other option. */
  choose(option: MenuOption, slots: readonly (ItemKind | null)[]): void {
    const item = option.useSlot === undefined ? null : (slots[option.useSlot] ?? null);
    this.current = option.useSlot === undefined || item === null ? null : { slot: option.useSlot, item };
  }
}
