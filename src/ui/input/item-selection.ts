import type { SelectedSpell } from "../../sim/commands/spells";
import type { ItemKind } from "../../sim/items/items";
import type { MenuOption } from "../menus/menu-options";

/** The inventory item chosen with Use, or the spell chosen with Cast, which the next click uses or cancels. */
export class ItemSelection {
  current: { readonly slot: number; readonly item: ItemKind } | null = null;
  spell: SelectedSpell | null = null;

  get slot(): number | null {
    return this.current?.slot ?? null;
  }

  clear(): void {
    this.current = null;
    this.spell = null;
  }

  /** Clears the selection if the selected slot no longer holds the item, e.g. after eating the last of it. */
  sync(slots: readonly (ItemKind | null)[]): void {
    if (this.current !== null && slots[this.current.slot] !== this.current.item) {
      this.current = null;
    }
  }

  /** Selects the item or spell an option uses, or clears the selection for any other option. */
  choose(option: MenuOption, slots: readonly (ItemKind | null)[]): void {
    const item = option.useSlot === undefined ? null : (slots[option.useSlot] ?? null);
    this.current = option.useSlot === undefined || item === null ? null : { slot: option.useSlot, item };
    this.spell = option.selectSpell ?? null;
  }
}
