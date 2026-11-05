import type { Point } from "../render/camera";
import type { GuiAssets } from "./gui-assets";

/** A size in client pixels, which are CSS pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** What each part of the interface draws with, and the size of the view it covers. */
export interface GuiCanvas {
  readonly ctx: CanvasRenderingContext2D;
  readonly assets: GuiAssets;
  readonly view: Size;
}

/** Fills the area with the sprite, whose tiles start at the area's top-left. */
export function fillTiled(ctx: CanvasRenderingContext2D, image: ImageBitmap, area: Point & Size, alpha = 1): void {
  ctx.save();
  ctx.fillStyle = ctx.createPattern(image, "repeat")!;
  ctx.globalAlpha = alpha;
  ctx.translate(area.x, area.y);
  ctx.fillRect(0, 0, area.width, area.height);
  ctx.restore();
}
