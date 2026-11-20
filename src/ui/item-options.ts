import { asksToDestroy } from "../sim/destroy-confirm";
import {
  isArmour,
  isFood,
  isForcingItem,
  isGear,
  isPoisonFood,
  isPotion,
  isStallItem,
  ITEM_NAMES,
  type ItemKind,
} from "../sim/items";
import { ITEM_STALLS } from "../sim/stall-items";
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

// the stall options left-click, as Menu Entry Swapper sets them (the cache lists Read before Study and Wield before
// Preach). Wield and Empty aren't built.
const STALL_ACTIONS = { drink: "Drink", study: "Study", preach: "Preach" } as const;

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
  const own = ownOption(item, slot);
  if (own !== null) {
    // the certificate's Read, which the swap moved below Study
    const read: MenuOption[] =
      item === "nuffs-certificate" ? [{ action: "Read", target, command: { type: "read", slot } }] : [];
    return [{ ...own, target }, ...read, use, asksToDestroy(item) ? destroy : drop];
  }
  if (asksToDestroy(item)) {
    return [use, destroy];
  }
  return [use, drop];
}

// the item's own left-click option above Use, if it has one
function ownOption(item: ItemKind, slot: number): Omit<MenuOption, "target"> | null {
  if (isForcingItem(item) || item === "ba-scroll") {
    return { action: "Read", command: { type: "read", slot } };
  }
  if (isStallItem(item)) {
    const { option } = ITEM_STALLS[item];
    return { action: STALL_ACTIONS[option], command: { type: option, slot } };
  }
  if (isPotion(item)) {
    return { action: "Drink", command: { type: "drink", slot } };
  }
  if (item === "locator-orb") {
    return { action: "Feel", command: { type: "feel", slot } };
  }
  if (isGear(item)) {
    return { action: isArmour(item) ? "Wear" : "Wield", command: { type: "wield", slot } };
  }
  return null;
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
