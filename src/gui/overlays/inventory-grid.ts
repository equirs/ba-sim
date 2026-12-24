import type { Point } from "../../render/camera";
import type { Rgba } from "../../render/view";
import type { ItemKind } from "../../sim/items/items";
import type { ItemDrag } from "../../ui/input/item-drag";
import { inventoryIcon } from "../gui-assets";
import type { GuiCanvas } from "../gui-canvas";
import { slotBounds } from "../tabs/side-panel";
import type { Rect, SidePanelLayout, SideTab } from "../tabs/side-panel-layout";

const SLOT_COUNT = 28;
// how far the pointer moves from where the press began before the overlay shows
const DISTANCE_TO_ACTIVATE_HOVER = 5;
const PREVIEW_ALPHA = 0.3;

/** The Inventory Grid plugin's settings. */
export interface InventoryGridOptions {
  readonly showItem: boolean;
  readonly showGrid: boolean;
  readonly showHighlight: boolean;
  readonly gridColor: Rgba;
  readonly highlightColor: Rgba;
}

/** What the overlay reads of the inventory this frame. */
export interface InventoryGridFrame {
  readonly layout: SidePanelLayout;
  readonly tab: SideTab | null;
  readonly drag: ItemDrag;
  readonly slots: readonly (ItemKind | null)[];
  readonly quantityAt: (slot: number) => number;
  readonly collectorLevel: number;
  readonly pointer: Point | null;
  readonly now: number;
}

/**
 * RuneLite's Inventory Grid plugin: while an inventory item drags, a grid over the slots, the slot under the pointer
 * highlighted, and faint previews of the two items trading places.
 */
export class InventoryGrid {
  // whether the pointer has moved far enough since the press, which stays so until the press ends
  private hoverActive = false;

  /** Draws the overlay with the plugin's settings, or nothing while it's off. */
  draw(canvas: GuiCanvas, frame: InventoryGridFrame, options: InventoryGridOptions | null): void {
    const press = frame.drag.pressedAt;
    if (press === null || options === null) {
      this.hoverActive = false;
      return;
    }
    const dragged = frame.slots[press.slot] ?? null;
    if (dragged !== null && frame.pointer !== null && this.shows(frame, press.from, frame.pointer)) {
      drawSlots(canvas, frame, { slot: press.slot, pointer: frame.pointer }, options);
    }
  }

  // shown past the drag delay once the pointer has moved far enough from the press
  private shows({ tab, drag, now }: InventoryGridFrame, from: Point, pointer: Point): boolean {
    if (tab !== "inventory" || !drag.heldPastDelay(now)) {
      return false;
    }
    this.hoverActive ||= Math.hypot(pointer.x - from.x, pointer.y - from.y) >= DISTANCE_TO_ACTIVATE_HOVER;
    return this.hoverActive;
  }
}

function drawSlots(
  canvas: GuiCanvas,
  frame: InventoryGridFrame,
  dragged: { readonly slot: number; readonly pointer: Point },
  options: InventoryGridOptions,
): void {
  const from = slotBounds(frame.layout, dragged.slot);
  const preview = (slot: number, bounds: Rect) => {
    const { collectorLevel } = frame;
    drawPreview(canvas, frame.slots[slot] ?? null, { quantity: frame.quantityAt(slot), collectorLevel }, bounds);
  };
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const bounds = slotBounds(frame.layout, slot);
    const hovered = contains(bounds, dragged.pointer);
    if (options.showItem && hovered) {
      preview(dragged.slot, bounds);
      preview(slot, from);
    }
    if (options.showHighlight && hovered) {
      fill(canvas.ctx, bounds, options.highlightColor);
    } else if (options.showGrid) {
      fill(canvas.ctx, bounds, options.gridColor);
    }
  }
}

// the item's icon without its quantity, faint
function drawPreview(
  { ctx, assets }: GuiCanvas,
  item: ItemKind | null,
  look: { readonly quantity: number; readonly collectorLevel: number },
  { x, y }: Rect,
): void {
  if (item === null) {
    return;
  }
  ctx.globalAlpha = PREVIEW_ALPHA;
  ctx.drawImage(inventoryIcon(assets, item, look), x, y);
  ctx.globalAlpha = 1;
}

function fill(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect, { r, g, b, a }: Rgba): void {
  ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
  ctx.fillRect(x, y, width, height);
}

function contains({ x, y, width, height }: Rect, point: Point): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}
