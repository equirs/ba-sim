import type { VisualMetronomeView } from "../../metronome/metronomes";
import { CHATBOX } from "../chat/chatbox";
import type { Point } from "../../render/camera";
import type { BitmapFont } from "../bitmap-font";
import type { GuiCanvas } from "../gui-canvas";
import type { TextRun } from "../../render/text-run";

// RuneLite's Above Chatbox Right snap corner: the box's bottom right this far in from the chatbox's top right
const BORDER = 5;
const SHADOW = "#000000";

/**
 * Draws Visual Metronome's box above the chatbox's right edge in its current color, with the tick number centered in
 * it. The plugin fits its RuneScape font to the box; the client's 12 point font scales by whole steps instead, as large
 * as fits inside the plugin's margin of a twelfth of the box.
 */
export function drawVisualMetronome(
  { ctx, assets, view }: GuiCanvas,
  { color, size, number }: VisualMetronomeView,
): void {
  const x = CHATBOX.width - BORDER - size;
  const y = view.height - CHATBOX.height - BORDER - size;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  if (number === null) {
    return;
  }
  const font = assets.fonts.plain12;
  const { maxAscent, maxDescent } = font.textExtent(number.text);
  const width = font.inkWidth(number.text);
  const height = maxAscent + maxDescent;
  const room = size - 2 * Math.max(2, Math.floor(size / 12));
  const scale = Math.max(1, Math.floor(Math.min(room / width, room / height)));
  const textX = x + Math.trunc((size - width * scale) / 2);
  const baseline = y + Math.trunc((size - height * scale) / 2) + maxAscent * scale;
  // RuneLite's text shadow is a pixel down and right at any size, so the scaled font draws it apart
  drawScaled(ctx, font, { text: number.text, color: SHADOW }, { x: textX + 1, y: baseline + 1, scale });
  drawScaled(ctx, font, number, { x: textX, y: baseline, scale });
}

function drawScaled(
  ctx: CanvasRenderingContext2D,
  font: BitmapFont,
  run: TextRun,
  { x, y, scale }: Point & { readonly scale: number },
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  font.draw(ctx, [run], { x: 0, y: 0 }, false);
  ctx.restore();
}
