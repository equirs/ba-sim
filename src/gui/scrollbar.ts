import type { GuiCanvas } from "./gui-canvas";
import type { SCROLLBAR_SPRITES } from "./sprites";

/** The width of the scrollbar, and the height of each arrow. */
export const SCROLLBAR_WIDTH = 16;
const WIDTH = SCROLLBAR_WIDTH;
const THUMB_END = 5;

export interface ScrollbarStyle {
  readonly parts: (typeof SCROLLBAR_SPRITES)[keyof typeof SCROLLBAR_SPRITES];
  readonly partAlpha: number;
  readonly arrowAlpha: number;
}

export interface ScrollbarPlace {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  /** The height of everything the list can scroll through. */
  readonly scrollHeight: number;
  /** How far down the list is scrolled, from 0 at the top to 1 at the bottom. */
  readonly position: number;
}

/** Returns the thumb's top and height, sized to the part shown and placed by the position along the track. */
export function scrollbarThumb({ y, height, scrollHeight, position }: ScrollbarPlace): { y: number; height: number } {
  const track = height - 2 * WIDTH;
  const thumb = Math.max(2 * THUMB_END, Math.floor((height * track) / scrollHeight));
  return { y: y + WIDTH + Math.floor((track - thumb) * position), height: thumb };
}

/** Draws a vertical scrollbar: arrows at the ends, and a thumb with rounded ends sized to the part shown. */
export function drawScrollbar({ ctx, assets }: GuiCanvas, style: ScrollbarStyle, place: ScrollbarPlace): void {
  const sprite = (id: number) => assets.sprites.get(id)!;
  const { parts } = style;
  const { x, y, height } = place;
  const track = height - 2 * WIDTH;
  const { y: thumbY, height: thumb } = scrollbarThumb(place);
  ctx.globalAlpha = style.partAlpha;
  tileDown(ctx, sprite(parts.track), x, [y + WIDTH, y + WIDTH + track]);
  tileDown(ctx, sprite(parts.thumbMiddle), x, [thumbY + THUMB_END, thumbY + thumb - THUMB_END]);
  ctx.drawImage(sprite(parts.thumbTop), x, thumbY);
  ctx.drawImage(sprite(parts.thumbBottom), x, thumbY + thumb - THUMB_END);
  ctx.globalAlpha = style.arrowAlpha;
  ctx.drawImage(sprite(parts.up), x, y);
  ctx.drawImage(sprite(parts.down), x, y + height - WIDTH);
  ctx.globalAlpha = 1;
}

// repeats a sprite down from one y to another, cutting the last copy short
function tileDown(
  ctx: CanvasRenderingContext2D,
  sprite: ImageBitmap,
  x: number,
  [from, to]: readonly [number, number],
): void {
  for (let y = from; y < to; y += sprite.height) {
    const height = Math.min(sprite.height, to - y);
    ctx.drawImage(sprite, 0, 0, sprite.width, height, x, y, sprite.width, height);
  }
}
