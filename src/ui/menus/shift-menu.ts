import type { Point } from "../../render/camera";
import type { Tile } from "../../sim/tile";
import type { ViewInputParts } from "../input/input-parts";
import type { MenuEntry } from "./context-menu";
import { addInventoryTag } from "./inventory-tag-menu";
import { markingEntries } from "./marker-menu";
import type { MenuOption } from "./menu-options";
import { addObjectMarkers } from "./object-marker-menu";

/** Where a shift right-click opened its menu. */
export interface ShiftClick {
  readonly tile: Tile | null;
  /** The inventory slot under the pointer, if any. */
  readonly slot: number | null;
  /** The page position, where color editors open. */
  readonly pagePoint: Point;
}

/** Adds the lines plugins list on a shift right-click: Object Markers, Ground Markers, Mark LOS and Inventory Tags. */
export function addShiftEntries(
  entries: MenuEntry[],
  options: readonly MenuOption[],
  parts: ViewInputParts,
  { tile, slot, pagePoint }: ShiftClick,
): void {
  const { timeline, objectMarkers } = parts;
  if (objectMarkers.on) {
    addObjectMarkers(entries, options, objectMarkers.marking(timeline.game.region), pagePoint);
  }
  if (tile !== null) {
    entries.push(...markingEntries(parts, tile, pagePoint));
  }
  const carried = { slot, inventory: timeline.shownInventory, equipment: timeline.player.equipment };
  addInventoryTag(entries, parts.inventoryTags, carried, pagePoint);
}
