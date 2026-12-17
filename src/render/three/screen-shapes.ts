import { sharpPixelRatio } from "../css-scale";
import type { Camera, Mesh } from "three";
import { rgbaCss } from "../../markers/marker-color";
import type { Point } from "../camera";
import { clickboxEdges, wholePixels } from "../clickbox-edges";
import type { UseOn } from "../../sim/commands/commands";
import type { IndicatedTile } from "../tile-indicators";
import { paintTile } from "../tile-paint";
import type { Footprint, MarkedShape } from "../view";
import type { Terrain } from "./arena/terrain";
import { clickboxShape, modelHull, toCanvas, type ViewSize } from "./clickbox";

/** Where the layer finds what it draws. */
export interface ShapeSources {
  readonly camera: Camera;
  readonly size: ViewSize;
  readonly terrain: Terrain;
  meshesOf(target: UseOn): Mesh[];
}

/**
 * Draws RuneLite's screen-space overlays over the 3D view: Tile Indicators' tiles, then marked objects' hulls,
 * clickboxes and tiles as Object Markers draws them.
 */
export class ScreenShapeLayer {
  readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;

  constructor(view: HTMLCanvasElement) {
    this.canvas.className = "view__shapes";
    view.after(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
  }

  draw(tiles: readonly IndicatedTile[], shapes: readonly MarkedShape[], sources: ShapeSources): void {
    const { ctx, canvas } = this;
    const { width, height } = sources.size;
    const ratio = sharpPixelRatio(canvas);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (const { tile, style } of tiles) {
      const corners = footprintCorners({ tile, width: 1, height: 1 }, sources);
      if (corners !== null) {
        paintTile(ctx, corners, style);
      }
    }
    for (const shape of shapes) {
      ctx.lineWidth = shape.width;
      ctx.strokeStyle = rgbaCss(shape.border);
      ctx.fillStyle = rgbaCss(shape.fill);
      if (shape.style === "tile") {
        this.polygon(footprintCorners(shape.footprint, sources));
        continue;
      }
      for (const mesh of sources.meshesOf(shape.target).filter((each) => each.visible)) {
        if (shape.style === "hull") {
          this.polygon(modelHull(mesh, sources.camera, sources.size));
        } else {
          this.clickbox(mesh, sources);
        }
      }
    }
  }

  // RuneLite's OverlayUtil.renderPolygon: the border, then the fill over it
  private polygon(points: readonly Point[] | null): void {
    if (points === null || points.length < 3) {
      return;
    }
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(({ x, y }) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }

  private clickbox(mesh: Mesh, { camera, size }: ShapeSources): void {
    const shape = clickboxShape(mesh, camera, size);
    if (shape === null || shape.hull.length < 3) {
      return;
    }
    const { ctx } = this;
    ctx.beginPath();
    for (const { from, to } of clickboxEdges(shape.rects, shape.hull)) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    // Java's default stroke caps, which close the corners between separate edges
    ctx.lineCap = "square";
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.save();
    ctx.beginPath();
    shape.hull.forEach(({ x, y }) => ctx.lineTo(x, y));
    ctx.clip();
    ctx.beginPath();
    for (const { left, top, right, bottom } of shape.rects.map(wholePixels)) {
      ctx.rect(left, top, right - left, bottom - top);
    }
    ctx.fill();
    ctx.restore();
  }
}

// the footprint's corners on the ground, or null when one is behind the camera
function footprintCorners({ tile, width, height }: Footprint, { terrain, camera, size }: ShapeSources): Point[] | null {
  const corners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ].map(([dx, dy]) => toCanvas(terrain.at({ x: tile.x + dx!, y: tile.y + dy! }), camera, size));
  return corners.every((corner) => corner !== null) ? (corners as Point[]) : null;
}
