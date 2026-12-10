import type { Point } from "../../render/camera";
import type { GuiCanvas, Size } from "../gui-canvas";
import { drawPanel } from "./overlay-panel";

// RuneLite's default infobox size, and the gap and row length of its infobox overlay
const SIZE = 35;
const GAP = 1;
const PER_ROW = 4;
// the caption's baseline above the box's bottom
const SEPARATOR = 3;

/** An infobox: an image with a caption along its bottom. */
export interface InfoBox {
  readonly image: ImageBitmap;
  readonly text: string;
  readonly color: string;
}

/**
 * Draws the infoboxes from the point in rows of 4, as RuneLite's infobox overlay does, and returns their size, or null
 * with none.
 */
export function drawInfoBoxes(canvas: GuiCanvas, boxes: readonly InfoBox[], at: Point): Size | null {
  boxes.forEach((box, i) => {
    const x = at.x + (i % PER_ROW) * (SIZE + GAP);
    const y = at.y + Math.floor(i / PER_ROW) * (SIZE + GAP);
    drawInfoBox(canvas, box, { x, y });
  });
  if (boxes.length === 0) {
    return null;
  }
  const columns = Math.min(boxes.length, PER_ROW);
  return { width: columns * (SIZE + GAP) - GAP, height: Math.ceil(boxes.length / PER_ROW) * (SIZE + GAP) - GAP };
}

// the background, the image centered and shrunk to fit, and the caption centered along the bottom with a shadow
function drawInfoBox({ ctx, assets }: GuiCanvas, { image, text, color }: InfoBox, { x, y }: Point): void {
  drawPanel(ctx, { x, y, width: SIZE, height: SIZE });
  const scale = Math.min(1, SIZE / image.width, SIZE / image.height);
  const width = Math.trunc(image.width * scale);
  const height = Math.trunc(image.height * scale);
  ctx.drawImage(image, x + Math.trunc((SIZE - width) / 2), y + Math.trunc((SIZE - height) / 2), width, height);
  const font = assets.fonts.plain12;
  font.draw(ctx, [{ text, color }], { x: x + Math.trunc((SIZE - font.width(text)) / 2), y: y + SIZE - SEPARATOR });
}
