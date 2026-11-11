import type { Point } from "../render/camera";
import type { GuiCanvas } from "./gui-canvas";

// the client's stack sizes: yellow below 100K, white in thousands, green in millions
const YELLOW = "#ffff00";
const WHITE = "#ffffff";
const GREEN = "#00ff80";
// the text's baseline below the icon's top (unverified against the client)
const BASELINE = 9;

/** Draws a stack's quantity at the icon's top-left, as the client does for stackable items above 1. */
export function drawQuantity({ ctx, assets }: GuiCanvas, quantity: number, icon: Point): void {
  if (quantity <= 1) {
    return;
  }
  assets.fonts.plain11.draw(ctx, [quantityRun(quantity)], { x: icon.x, y: icon.y + BASELINE });
}

/** Returns a stack's quantity as the client writes it, e.g. "300", "150K" or "12M". */
export function quantityRun(quantity: number): { readonly text: string; readonly color: string } {
  if (quantity < 100_000) {
    return { text: String(quantity), color: YELLOW };
  }
  if (quantity < 10_000_000) {
    return { text: `${Math.floor(quantity / 1000)}K`, color: WHITE };
  }
  return { text: `${Math.floor(quantity / 1_000_000)}M`, color: GREEN };
}
