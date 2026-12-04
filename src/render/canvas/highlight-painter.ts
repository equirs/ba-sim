import type { Game } from "../../sim/game";
import { targetTile } from "../../sim/commands/interactions";
import type { Camera } from "../camera";
import { stackSquare } from "./ground-painter";
import { objectBox } from "./object-painter";
import type { ModelHighlight } from "../view";

/** Draws each highlight as a box around its target's square, since the top-down view has no models to outline. */
export function paintHighlights(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  game: Game,
  highlights: readonly ModelHighlight[],
): void {
  for (const { target, color, width } of highlights) {
    const box =
      target.kind === "ground-item"
        ? stackSquare(camera, target.tile, target.item)
        : objectBox(camera, targetTile(game, target));
    ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a / 255})`;
    ctx.lineWidth = width;
    ctx.strokeRect(box.x - width / 2, box.y - width / 2, box.size + width, box.size + width);
  }
}
