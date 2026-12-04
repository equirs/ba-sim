import type { Point } from "../../render/camera";
import type { MenuOption, MenuText } from "../../ui/menus/menu-options";
import type { GuiCanvas } from "../gui-canvas";
import { menuRuns, WHITE } from "../menu-text";

// the client draws its mouseover text from this pen position
const MOUSEOVER = { x: 4, y: 15 };
// RuneLite's tooltip: its overlay background, a darker and a lighter edge, padding, and its gap below the cursor
const TOOLTIP = {
  background: "rgba(70, 61, 50, 0.61)",
  outside: "rgba(56, 48, 35, 0.61)",
  inside: "rgba(90, 82, 69, 0.61)",
  padding: 4,
  below: 24,
};
// options RuneLite's Mouse Tooltips leaves without a tooltip
const UNTIPPED = new Set(["Walk here", "Cancel"]);

/**
 * Draws the client's mouseover text: the left-click option, and how many more the right-click menu has. A selected
 * item's text shows when there is no option.
 */
export function drawMouseover(
  { ctx, assets }: GuiCanvas,
  options: readonly MenuOption[],
  selectedItem: MenuText | null,
): void {
  const top = options[0] ?? selectedItem;
  if (top === null) {
    return;
  }
  const more = options.length > 1 ? [{ text: ` / ${options.length - 1} more options`, color: WHITE }] : [];
  assets.fonts.bold12.draw(ctx, [...menuRuns(top), ...more], MOUSEOVER);
}

/** Draws the mouseover text, and the cursor's tooltip when that is on and the pointer is over the view. */
export function drawHoverText(
  canvas: GuiCanvas,
  options: readonly MenuOption[],
  pointer: Point | null,
  { selection, tooltips }: { readonly selection: MenuText | null; readonly tooltips: boolean },
): void {
  drawMouseover(canvas, options, selection);
  if (pointer !== null && tooltips) {
    drawCursorTooltip(canvas, options, pointer);
  }
}

/** Draws RuneLite's Mouse Tooltips box for the left-click option, under the cursor and kept inside the view. */
export function drawCursorTooltip(
  { ctx, assets, view }: GuiCanvas,
  options: readonly MenuOption[],
  pointer: Point,
): void {
  const top = options[0];
  if (top === undefined || UNTIPPED.has(top.action)) {
    return;
  }
  const runs = menuRuns(top);
  const font = assets.fonts.plain12;
  const width = font.width(runs.map((run) => run.text).join("")) + TOOLTIP.padding * 2;
  const height = font.ascent + TOOLTIP.padding * 2;
  const x = Math.min(pointer.x, view.width - width);
  const y = Math.min(pointer.y + TOOLTIP.below, view.height - height);
  ctx.fillStyle = TOOLTIP.background;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = TOOLTIP.outside;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.strokeStyle = TOOLTIP.inside;
  ctx.strokeRect(x + 1.5, y + 1.5, width - 3, height - 3);
  font.draw(ctx, runs, { x: x + TOOLTIP.padding, y: y + TOOLTIP.padding + font.ascent });
}
