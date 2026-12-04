// RuneLite's top-left overlay corner and its panel: border, least width, line height, and colors
export const CORNER = { x: 5, y: 20 };
export const BORDER = 4;
export const MIN_WIDTH = 129;
// the RuneScape font's line height in RuneLite overlays, which the client's 12 point font stands in for
export const LINE_HEIGHT = 16;
/** The space between overlays stacked in one corner. */
export const GAP = 2;
const BACKGROUND = {
  fill: "rgba(70, 61, 50, 0.612)",
  outside: "rgba(56, 48, 40, 0.855)",
  inside: "rgba(84, 73, 60, 0.855)",
};

/** Draws RuneLite's panel background: a fill, a darker outer edge and a lighter inner one. */
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
): void {
  ctx.fillStyle = BACKGROUND.fill;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = BACKGROUND.outside;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.strokeStyle = BACKGROUND.inside;
  ctx.strokeRect(x + 1.5, y + 1.5, width - 3, height - 3);
}
