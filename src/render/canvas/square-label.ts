import type { Point } from "../camera";
import { PALETTE } from "../palette";

/** Writes the label in the middle of an NPC's square, smaller for spawn times so they fit. */
export function paintSquareLabel(ctx: CanvasRenderingContext2D, label: string, center: Point, halfSide: number): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.label;
  ctx.font = `bold ${Math.floor(halfSide * (label.length > 2 ? 0.8 : 1.2))}px system-ui, sans-serif`;
  ctx.fillText(label, center.x, center.y + 1);
}
