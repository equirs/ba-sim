import { cssColor, type TileMarker } from "../markers/tile-markers";
import type { Camera } from "./camera";

/** Outlines marked tiles in their colors, with their labels, like RuneLite's ground markers. */
export function paintMarkers(ctx: CanvasRenderingContext2D, camera: Camera, markers: readonly TileMarker[]): void {
  const size = camera.tileSize;
  for (const marker of markers) {
    const corner = camera.tileCorner({ x: marker.regionX, y: marker.regionY });
    const color = cssColor(marker.color);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(corner.x + 1, corner.y + 1, size - 2, size - 2);
    if (marker.label) {
      ctx.fillStyle = color;
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(marker.label, corner.x + size / 2, corner.y - 2);
    }
  }
}
