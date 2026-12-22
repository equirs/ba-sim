import { blockPixelRatio } from "../render/css-scale";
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

/** How buttons the sim doesn't support draw. */
export const UNSUPPORTED = { alpha: 0.4, filter: "grayscale(1)" };

/** Fills the area with the sprite, whose tiles start at the area's top-left. */
export function fillTiled(ctx: CanvasRenderingContext2D, image: ImageBitmap, area: Point & Size, alpha = 1): void {
  ctx.save();
  ctx.fillStyle = ctx.createPattern(image, "repeat")!;
  ctx.globalAlpha = alpha;
  ctx.translate(area.x, area.y);
  ctx.fillRect(0, 0, area.width, area.height);
  ctx.restore();
}

// the corners of an options button (client scripts 835 and 836)
const BUTTON_CORNER = 6;

/** Draws an options button's nine consecutive sprites, left to right and top to bottom, with tiled edges and center. */
export function drawOptionsButton(
  ctx: CanvasRenderingContext2D,
  piece: (index: number) => ImageBitmap,
  box: Point & Size,
): void {
  const c = BUTTON_CORNER;
  const [middleWidth, middleHeight] = [box.width - 2 * c, box.height - 2 * c];
  const [right, bottom] = [box.x + box.width - c, box.y + box.height - c];
  ctx.drawImage(piece(0), box.x, box.y);
  fillTiled(ctx, piece(1), { x: box.x + c, y: box.y, width: middleWidth, height: c });
  ctx.drawImage(piece(2), right, box.y);
  fillTiled(ctx, piece(3), { x: box.x, y: box.y + c, width: c, height: middleHeight });
  fillTiled(ctx, piece(4), { x: box.x + c, y: box.y + c, width: middleWidth, height: middleHeight });
  fillTiled(ctx, piece(5), { x: right, y: box.y + c, width: c, height: middleHeight });
  ctx.drawImage(piece(6), box.x, bottom);
  fillTiled(ctx, piece(7), { x: box.x + c, y: bottom, width: middleWidth, height: c });
  ctx.drawImage(piece(8), right, bottom);
}

/**
 * Keeps the canvas at the view's size in device pixels, or in whole blocks while stretched. Returns the pixels per
 * client pixel.
 */
export function fitCanvas(canvas: HTMLCanvasElement, view: Size): number {
  const ratio = blockPixelRatio(canvas);
  const [width, height] = [Math.round(view.width * ratio), Math.round(view.height * ratio)];
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return ratio;
}
