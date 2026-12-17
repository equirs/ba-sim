import { argbOf, opaqueColor } from "../../markers/marker-color";
import type { Point } from "../../render/camera";
import type { Equipment } from "../../sim/combat/equipment";
import { EQUIPMENT_SLOTS } from "../../sim/combat/gear";
import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";
import type { InventoryTags } from "../plugins/inventory-tags";
import type { InventoryTagsPlugin } from "../plugins/inventory-tags-plugin";
import { openColorPopover } from "../settings/color-alpha";
import type { MenuEntry } from "./context-menu";

// the color the picker starts at for an untagged item
const PICK_START = "#ffffff";
const OPAQUE = 255;

/**
 * Returns RuneLite's "Inventory tag" line for an inventory item. Its submenu holds a Color line for each other color
 * tagged on the inventory or worn items, then Pick, then Reset for a tagged item. Pick's editor opens at the page point.
 */
export function inventoryTagEntry(
  tags: InventoryTags,
  item: ItemKind,
  carried: readonly ItemKind[],
  editorAt: Point,
): MenuEntry {
  const tag = tags.colorOf(item);
  const colors = new Set(carried.map((kind) => tags.colorOf(kind)).filter((color) => color !== null && color !== tag));
  const start = argbOf(tag ?? PICK_START, OPAQUE);
  const pick = () =>
    openColorPopover(start, editorAt, (picked) => tags.set(item, opaqueColor(picked)), { alpha: false });
  const submenu: MenuEntry[] = [
    ...[...colors].map((color) => ({
      action: "Color",
      actionColor: color!,
      target: null,
      select: () => tags.set(item, color!),
    })),
    { action: "Pick", target: null, select: pick },
    ...(tag === null ? [] : [{ action: "Reset", target: null, select: () => tags.unset(item) }]),
  ];
  return { action: "Inventory tag", target: { name: ITEM_NAMES[item], kind: "item" }, select: () => {}, submenu };
}

/** The items a player carries, and the inventory slot a menu opened on, if any. */
export interface CarriedItems {
  readonly slot: number | null;
  readonly inventory: readonly (ItemKind | null)[];
  readonly equipment: Equipment;
}

/**
 * Puts the "Inventory tag" line under an inventory item's Examine, as RuneLite's plugin does on a shift right-click.
 * The client lists no Examine with an item or spell selected, which leaves the menu as it is.
 */
export function addInventoryTag(
  entries: MenuEntry[],
  plugin: InventoryTagsPlugin,
  { slot, inventory, equipment }: CarriedItems,
  editorAt: Point,
): void {
  const item = slot === null ? null : inventory[slot];
  const examine = entries.findIndex(({ action, target }) => action === "Examine" && target?.kind === "item");
  if (!plugin.on || item === null || item === undefined || examine < 0) {
    return;
  }
  const worn = EQUIPMENT_SLOTS.map((each) => equipment.get(each)?.kind ?? null);
  const carried = [...inventory, ...worn].filter((kind): kind is ItemKind => kind !== null);
  entries.splice(examine + 1, 0, inventoryTagEntry(plugin.tags, item, carried, editorAt));
}
