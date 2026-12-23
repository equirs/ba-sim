import { rgbaCss } from "../../markers/marker-color";
import type { Camera } from "../camera";
import type { MarkedShape } from "../view";

// how far hulls and clickboxes are inside the footprint, as a share of a tile, like the view's object boxes
const OBJECT_INSET = 0.15;

/** Draws marked objects as the top-down view's stand-ins for their shapes: a box for the model, the footprint for tiles. */
export function paintMarkedShapes(ctx: CanvasRenderingContext2D, camera: Camera, shapes: readonly MarkedShape[]): void {
  for (const { style, footprint, border, fill, width } of shapes) {
    const { tile } = footprint;
    const corner = camera.tileCorner({ x: tile.x, y: tile.y + footprint.height - 1 });
    const inset = style === "tile" ? 0 : camera.tileSize * OBJECT_INSET;
    const [x, y] = [corner.x + inset, corner.y + inset];
    const [w, h] = [footprint.width * camera.tileSize - 2 * inset, footprint.height * camera.tileSize - 2 * inset];
    ctx.lineWidth = width;
    ctx.strokeStyle = rgbaCss(border);
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = rgbaCss(fill);
    ctx.fillRect(x, y, w, h);
  }
}
