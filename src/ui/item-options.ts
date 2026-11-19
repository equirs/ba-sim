import { asksToDestroy } from "../sim/destroy-confirm";
import { isArmour, isFood, isForcingItem, isGear, isPoisonFood, ITEM_NAMES, type ItemKind } from "../sim/items";
import { hornOptions, isHorn } from "./horn-menu";
import type { AlchSpell } from "../sim/commands";
import { castOptions, examineOption, type MenuOption } from "./menu-options";

/**
 * Returns the options for an inventory item, top first. Defender food drops on left-click, as defenders set up with
 * menu swaps, and other items select to use. Shift-click destroys food. With an item or spell selected, the only option
 * uses it on this one, and the selected item itself has none.
 */
export function itemOptions(
  slots: readonly (ItemKind | null)[],
  slot: number,
  shift: boolean,
  selected: { readonly slot?: number | null; readonly spell?: AlchSpell | null } = {},
): MenuOption[] {
  const { slot: selectedSlot = null, spell = null } = selected;
  const item = slots[slot];
  if (spell !== null) {
    return castOptions(slots, slot, spell);
  }
  if (selectedSlot !== null) {
    return useOnItemOptions(slots, selectedSlot, slot);
  }
  if (item === null || item === undefined) {
    return [];
  }
  return [...ownOptions(item, slot, shift), itemExamine(item)];
}

/** Returns the Examine line for an item, held, worn or on the ground. */
export function itemExamine(item: ItemKind): MenuOption {
  return examineOption("item", ITEM_NAMES[item]);
}

// an item's options above Examine, with shift putting Destroy first where it has one
function ownOptions(item: ItemKind, slot: number, shift: boolean): MenuOption[] {
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  if (isHorn(item)) {
    return hornOptions(item, slot);
  }
  if (item === "collection-bag") {
    return [{ action: "Empty", target, command: { type: "empty-bag" } }];
  }
  const use: MenuOption = { action: "Use", target, command: null, useSlot: slot };
  const drop: MenuOption = { action: "Drop", target, command: { type: "drop", slot } };
  const destroy: MenuOption = { action: "Destroy", target, command: { type: "destroy", slot } };
  if (isFood(item)) {
    return shift ? [destroy, drop] : [drop, destroy];
  }
  if (isPoisonFood(item)) {
    return shift ? [destroy, use] : [use, destroy];
  }
  if (isForcingItem(item)) {
    return [{ action: "Read", target, command: { type: "read", slot } }, use, destroy];
  }
  if (item === "locator-orb") {
    return [{ action: "Feel", target, command: { type: "feel", slot } }, use, destroy];
  }
  if (asksToDestroy(item)) {
    return [use, destroy];
  }
  if (isGear(item)) {
    const action = isArmour(item) ? "Wear" : "Wield";
    return [{ action, target, command: { type: "wield", slot } }, use, drop];
  }
  return [use, drop];
}

function useOnItemOptions(slots: readonly (ItemKind | null)[], from: number, to: number): MenuOption[] {
  const [using, item] = [slots[from], slots[to]];
  if (from === to || !using || !item) {
    return [];
  }
  return [
    {
      action: "Use",
      using: ITEM_NAMES[using],
      target: { name: ITEM_NAMES[item], kind: "item" },
      command: { type: "use-item", from, to },
    },
  ];
}
