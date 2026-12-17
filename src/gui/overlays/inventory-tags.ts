import type { Point } from "../../render/camera";
import type { ItemKind } from "../../sim/items/items";
import { itemOutline } from "../item-outline";

/** The Inventory Tags plugin's display settings and tags, as RuneLite's InventoryTagsOverlay reads them. */
export interface InventoryTagsView {
  readonly outline: boolean;
  readonly underline: boolean;
  readonly fill: boolean;
  /** The fill's alpha, 0 to 255. */
  readonly fillOpacity: number;
  /** Returns the item's tag color as "#rrggbb", or null when it has none. */
  readonly colorOf: (item: ItemKind) => string | null;
}

// the item's bounds in the slot, which the underline runs under 2 pixels down
const ITEM = { width: 36, height: 32 };
const UNDERLINE_GAP = 2;

const fills = new WeakMap<ImageBitmap, Map<string, OffscreenCanvas>>();

/** An item as drawn in a slot: its kind, its image and the image's top left corner. */
export interface DrawnItem {
  readonly item: ItemKind;
  readonly image: ImageBitmap;
  readonly at: Point;
}

/** Draws the item's tag over it, if it has one. */
export function drawItemTag(
  ctx: CanvasRenderingContext2D,
  { item, image, at }: DrawnItem,
  view: InventoryTagsView,
): void {
  const color = view.colorOf(item);
  if (color === null) {
    return;
  }
  if (view.outline) {
    ctx.drawImage(itemOutline(image, color), at.x - 1, at.y - 1);
  }
  if (view.fill) {
    ctx.drawImage(itemFill(image, color, view.fillOpacity), at.x, at.y);
  }
  if (view.underline) {
    // Java's drawLine covers both end points
    ctx.fillStyle = color;
    ctx.fillRect(at.x, at.y + ITEM.height + UNDERLINE_GAP, ITEM.width + 1, 1);
  }
}

// the item's opaque pixels in the color at the opacity, like RuneLite's ImageUtil.fillImage
function itemFill(image: ImageBitmap, color: string, opacity: number): OffscreenCanvas {
  const key = `${color}/${opacity}`;
  const byKey = fills.get(image) ?? new Map<string, OffscreenCanvas>();
  fills.set(image, byKey);
  let fill = byKey.get(key);
  if (fill === undefined) {
    fill = new OffscreenCanvas(image.width, image.height);
    const ctx = fill.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color + opacity.toString(16).padStart(2, "0");
    ctx.fillRect(0, 0, fill.width, fill.height);
    byKey.set(key, fill);
  }
  return fill;
}
