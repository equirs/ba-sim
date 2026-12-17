import { rgbaCss } from "../markers/marker-color";
import type { Point } from "./camera";
import type { TileStyle } from "./tile-indicators";

/**
 * Draws a tile from its corners on the canvas: the border, or only its corners, then the fill over it, as RuneLite's
 * renderPolygon and Corner Tile Indicators draw it.
 */
export function paintTile(ctx: CanvasRenderingContext2D, corners: readonly Point[], style: TileStyle): void {
  ctx.lineWidth = style.width;
  ctx.strokeStyle = rgbaCss(style.border);
  ctx.beginPath();
  if (style.corners) {
    for (const { from, to } of cornerLines(corners, style.cornerSize)) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    // Java's default stroke caps
    ctx.lineCap = "square";
    ctx.stroke();
    ctx.lineCap = "butt";
  } else {
    corners.forEach(({ x, y }) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.stroke();
  }
  ctx.fillStyle = rgbaCss(style.fill);
  ctx.beginPath();
  corners.forEach(({ x, y }) => ctx.lineTo(x, y));
  ctx.fill();
}

/** Returns the lines from each corner a share of the way toward both neighbors: 1 over the corner size. */
export function cornerLines(corners: readonly Point[], cornerSize: number): { from: Point; to: Point }[] {
  const share = 1 / Math.max(1, cornerSize);
  return corners.flatMap((corner, i) => {
    const toward = (other: Point) => ({
      from: corner,
      to: { x: corner.x + (other.x - corner.x) * share, y: corner.y + (other.y - corner.y) * share },
    });
    return [toward(corners[(i + 1) % corners.length]!), toward(corners.at(i - 1)!)];
  });
}
