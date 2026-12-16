import { PLAIN } from "./plain-colors";
import type { IconLabel } from "./sprite-labels";

/** The sides a piece draws a line on, as any of "t", "b", "l" and "r", e.g. "tl" for a top-left corner. */
export type Sides = string;

/** Draws a line on each outer side of a piece the canvas's size. */
export function drawSides(ctx: OffscreenCanvasRenderingContext2D, sides: Sides, color: string): void {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = color;
  if (sides.includes("t")) {
    ctx.fillRect(0, 0, width, 1);
  }
  if (sides.includes("b")) {
    ctx.fillRect(0, height - 1, width, 1);
  }
  if (sides.includes("l")) {
    ctx.fillRect(0, 0, 1, height);
  }
  if (sides.includes("r")) {
    ctx.fillRect(width - 1, 0, 1, height);
  }
}

const TONE_COLORS: Readonly<Record<IconLabel["tone"], string>> = {
  lit: PLAIN.litText,
  dim: PLAIN.dimText,
  plain: PLAIN.text,
};
const MIN_FONT = 7;
const MAX_FONT = 11;

/** Draws an icon's label centered in its box, on as many lines and as small as it takes to fit. */
export function drawIcon(
  ctx: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  label: IconLabel,
): void {
  const words = label.text.split(/[\s-]+/);
  let size = MAX_FONT;
  let lines = fitLines(ctx, words, width, size);
  while (size > MIN_FONT && (lines.length * size > height || lines.some((line) => measure(ctx, line, size) > width))) {
    size -= 1;
    lines = fitLines(ctx, words, width, size);
  }
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const top = height / 2 - ((lines.length - 1) * size) / 2;
  lines.forEach((line, i) => {
    ctx.fillStyle = PLAIN.edge;
    ctx.fillText(line, width / 2 + 1, top + i * size + 1, width);
    ctx.fillStyle = TONE_COLORS[label.tone];
    ctx.fillText(line, width / 2, top + i * size, width);
  });
}

// the words in as few lines as fit the width
function fitLines(
  ctx: OffscreenCanvasRenderingContext2D,
  words: readonly string[],
  width: number,
  size: number,
): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && measure(ctx, `${last} ${word}`, size) <= width) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

function measure(ctx: OffscreenCanvasRenderingContext2D, text: string, size: number): number {
  ctx.font = `bold ${size}px sans-serif`;
  return ctx.measureText(text).width;
}
