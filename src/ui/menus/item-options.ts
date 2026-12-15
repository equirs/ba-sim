import { asksToDestroy } from "../../sim/items/destroy-confirm";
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
} from "../../sim/items/items";
import { ITEM_STALLS } from "../../sim/items/stall-items";
import { hornOptions, isHorn } from "./horn-menu";
import type { SelectedSpell } from "../../sim/commands/spells";
import { castOptions, examineOption, type MenuOption } from "./menu-options";
import type { DisplayOptions } from "../../render/view";
import { DEFAULT_DISPLAY } from "../settings/display-defaults";

/** The Menu Entry Swaps plugin's settings. */
export type MenuSwaps = Pick<
  DisplayOptions,
  "swapCollectorDefensive" | "swapBagEmpty" | "swapNuffsStudy" | "swapBookPreach"
>;

/** What an item's menu depends on besides the item: the item or spell selected, and the menu swaps. */
export interface ItemMenuContext {
  readonly slot?: number | null;
  readonly spell?: SelectedSpell | null;
  /** The plugin's defaults when left out. */
  readonly swaps?: MenuSwaps;
}

/**
 * Returns the options for an inventory item, top first. Defender food drops on left-click, as defenders set up with
 * menu swaps, and other items select to use. Shift-click destroys food. With an item or spell selected, the only option
 * uses it on this one, and the selected item itself has none.
 */
export function itemOptions(
  slots: readonly (ItemKind | null)[],
  slot: number,
  shift: boolean,
  context: ItemMenuContext = {},
): MenuOption[] {
  const { slot: selectedSlot = null, spell = null, swaps = DEFAULT_DISPLAY } = context;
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
  return [...ownOptions(item, slot, shift, swaps), itemExamine(item)];
}

/** Returns the Examine line for an item, held, worn or on the ground. */
export function itemExamine(item: ItemKind): MenuOption {
  return examineOption("item", ITEM_NAMES[item]);
}

const STALL_ACTIONS = { drink: "Drink", study: "Study", preach: "Preach", scan: "Scan" } as const;
// ops after the own option that do nothing yet, which the client lists before Use
const UNBUILT_OPS: Partial<Record<ItemKind, readonly string[]>> = {
  "commorb-v2": ["Contact", "Playback"],
  "pet-rock": ["Wield"],
  "berserker-ring-i": ["Uncharge"],
};

// an item's options above Examine, with shift putting Destroy first where it has one. Drop does nothing on a horn or
// the bag, and Look-in, the shrink's Empty, the commorb's Contact and Playback, the pet rock's Wield and the berserker ring's Uncharge aren't built
function ownOptions(item: ItemKind, slot: number, shift: boolean, swaps: MenuSwaps): MenuOption[] {
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  const use: MenuOption = { action: "Use", target, command: null, useSlot: slot };
  const drop: MenuOption = { action: "Drop", target, command: { type: "drop", slot } };
  const destroy: MenuOption = { action: "Destroy", target, command: { type: "destroy", slot } };
  if (isHorn(item)) {
    return hornOptions(item, { use, drop }, swaps.swapCollectorDefensive);
  }
  const swappable = swappableOptions(item, slot, swaps);
  if (swappable !== null) {
    return [...swappable.map((option) => ({ ...option, target })), use, asksToDestroy(item) ? destroy : drop];
  }
  if (isFood(item)) {
    return shift ? [destroy, drop] : [drop, destroy];
  }
  if (isPoisonFood(item)) {
    return shift ? [destroy, use] : [use, destroy];
  }
  const own = ownOption(item, slot);
  if (own !== null) {
    const unbuilt = (UNBUILT_OPS[item] ?? []).map((action) => ({ action, target, command: null }));
    return [{ ...own, target }, ...unbuilt, use, asksToDestroy(item) ? destroy : drop];
  }
  if (asksToDestroy(item)) {
    return [use, destroy];
  }
  return [use, drop];
}

// the first two options of an item whose left-click Menu Entry Swaps can change, in the order the swap leaves them
function swappableOptions(item: ItemKind, slot: number, swaps: MenuSwaps): Omit<MenuOption, "target">[] | null {
  const pair = (first: Omit<MenuOption, "target">, second: Omit<MenuOption, "target">, swapped: boolean) =>
    swapped ? [second, first] : [first, second];
  switch (item) {
    case "collection-bag":
      return pair(
        { action: "Look-in", command: null },
        { action: "Empty", command: { type: "empty-bag" } },
        swaps.swapBagEmpty,
      );
    case "nuffs-certificate":
      return pair({ action: "Read", command: { type: "read", slot } }, ownOption(item, slot)!, swaps.swapNuffsStudy);
    case "book-of-egg":
      return pair({ action: "Wield", command: { type: "wield", slot } }, ownOption(item, slot)!, swaps.swapBookPreach);
    default:
      return null;
  }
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
  if (item === "pet-rock") {
    return { action: "Interact", command: { type: "pet-rock", slot } };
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
