import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import type { Size } from "../gui-canvas";
import type { Rect } from "../tabs/side-panel-layout";
import { anchorsOf, autoOrigins, clampToCanvas, toAbsolute, toOrigin, type Anchors } from "./anchors";
import { loadPlacements, savePlacements, type Placement } from "./placements";
import { snapCorners, type SnapCorner, type SnapPosition } from "./snap-corner";

// the space between overlays stacked in a corner
const PADDING = 2;
const COLORS = {
  outline: "rgba(255, 255, 0, 0.392)",
  dragged: "rgba(255, 255, 0, 0.784)",
  corner: "rgba(0, 255, 255, 0.196)",
  cornerHovered: "rgba(0, 255, 0, 0.392)",
} as const;
const POSITION_ORDER: readonly SnapPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-right",
  "above-chatbox-right",
  "canvas-top-right",
];

/** An overlay the player can move while overlays are managed. */
export interface ArrangedOverlay {
  /** The name its placement is saved under. */
  readonly name: string;
  /** The snap corner it stacks in by default. */
  readonly position: SnapPosition;
  /** RuneLite's priority, where a higher one stacks nearer the corner. */
  readonly priority: number;
  /** Draws the overlay with its top-left at the point, and returns its size, or null when it shows nothing. */
  readonly render: (at: Point) => Size | null;
}

type Held = { readonly overlay: string } | { readonly corner: SnapCorner };

/**
 * Lays out RuneLite's overlays in their snap corners, or where the player moved them. While overlays are managed
 * (holding Alt), a drag moves an overlay or a corner, dropping an overlay on a corner snaps it there, and a right click
 * resets one.
 */
export class OverlayArranger {
  private readonly corners = snapCorners();
  private readonly placements: Map<string, Placement>;
  // each overlay's bounds as drawn this frame and last frame, and the corner it stacks in by default
  private drawn = new Map<string, Rect>();
  private lastDrawn = new Map<string, Rect>();
  private readonly defaults = new Map<string, SnapPosition>();
  private anchors: Anchors = anchorsOf({ width: 0, height: 0 }, "classic");
  private pointer: Point | null = null;
  private managing = false;
  private held: { readonly what: Held; readonly offset: Point } | null = null;

  constructor(private readonly storage: Storage | null) {
    this.placements = loadPlacements(storage, this.corners);
  }

  /** Starts a frame: places the snap corners for the canvas and layout. */
  begin(canvas: Size, layout: ClientLayout, pointer: Point | null, chatCollapsed = false): void {
    this.anchors = anchorsOf(canvas, layout, chatCollapsed);
    this.pointer = pointer;
    this.lastDrawn = this.drawn;
    this.drawn = new Map();
    this.corners.forEach((corner) => corner.begin(this.anchors));
  }

  /** Draws the overlays that stack in snap corners, under the client's interfaces. */
  drawStacked(ctx: CanvasRenderingContext2D, overlays: readonly ArrangedOverlay[]): void {
    const stacked = overlays.filter((overlay) => this.placements.get(overlay.name)?.location === undefined);
    const order = (overlay: ArrangedOverlay) => POSITION_ORDER.indexOf(this.positionOf(overlay));
    stacked.sort((a, b) => order(a) - order(b) || b.priority - a.priority);
    for (const overlay of stacked) {
      this.defaults.set(overlay.name, overlay.position);
      const corner = this.cornerAt(this.positionOf(overlay));
      const last = this.lastDrawn.get(overlay.name) ?? { width: 0, height: 0 };
      const at = clampToCanvas(corner.nextDrawPosition(last), last, this.anchors.canvas);
      const bounds = this.draw(ctx, overlay, at);
      if (bounds !== null && bounds.width + bounds.height > 0) {
        corner.stack(bounds, PADDING);
      }
    }
  }

  /** Draws the snap corners while overlays are managed, then the moved overlays, over the client's interfaces. */
  drawMoved(ctx: CanvasRenderingContext2D, overlays: readonly ArrangedOverlay[]): void {
    if (this.managing) {
      this.corners.forEach((corner) => this.drawCorner(ctx, corner));
    }
    for (const overlay of overlays) {
      const location = this.placements.get(overlay.name)?.location;
      if (location !== undefined) {
        this.defaults.set(overlay.name, overlay.position);
        const last = this.lastDrawn.get(overlay.name) ?? { width: 0, height: 0 };
        const at = toAbsolute(location, location.originX, location.originY, this.anchors);
        this.draw(ctx, overlay, clampToCanvas(at, last, this.anchors.canvas));
      }
    }
  }

  /** Turns managing on or off, as the Alt key goes down or up. */
  setManaging(managing: boolean): void {
    if (this.managing && !managing) {
      this.held = null;
      this.save();
    }
    this.managing = managing;
  }

  /**
   * Presses an overlay or corner at the point while managing, and returns whether one took the press. The left button
   * picks it up and the right one resets it.
   */
  press(point: Point, button: number): boolean {
    const hovered = this.managing ? this.hovered(point) : null;
    if (hovered === null || (button !== 0 && button !== 2)) {
      return false;
    }
    if (button === 2) {
      this.reset(hovered.what);
    } else {
      this.held = { what: hovered.what, offset: { x: point.x - hovered.bounds.x, y: point.y - hovered.bounds.y } };
    }
    return true;
  }

  /** Moves the held overlay or corner with the pointer, kept on the canvas. */
  drag(point: Point): void {
    const { held, anchors } = this;
    const { width, height } = anchors.canvas;
    if (held === null || point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) {
      return;
    }
    const wanted = { x: point.x - held.offset.x, y: point.y - held.offset.y };
    if ("corner" in held.what) {
      held.what.corner.dragTo(clampToCanvas(wanted, held.what.corner.area(), anchors.canvas), anchors);
      return;
    }
    const size = this.drawn.get(held.what.overlay) ?? { width: 0, height: 0 };
    const at = clampToCanvas(wanted, size, anchors.canvas);
    const { originX, originY } = autoOrigins({ ...at, ...size }, anchors.canvas);
    this.placements.set(held.what.overlay, {
      location: { ...toOrigin(at, originX, originY, anchors), originX, originY },
    });
  }

  /** Lets go of the held overlay, snapping it into the corner under the pointer, if any. */
  release(point: Point): boolean {
    const held = this.held;
    if (held === null) {
      return false;
    }
    if ("overlay" in held.what) {
      this.snap(held.what.overlay, point);
    }
    this.held = null;
    this.save();
    return true;
  }

  // a corner dropped on keeps the overlay there, and its own corner puts it back in place
  private snap(name: string, point: Point): void {
    const corner = this.corners.find((candidate) => contains(candidate.area(), point));
    if (corner === undefined) {
      return;
    }
    if (corner.position === this.defaults.get(name)) {
      this.placements.delete(name);
    } else {
      this.placements.set(name, { position: corner.position });
    }
  }

  private reset(what: Held): void {
    if ("corner" in what) {
      what.corner.reset();
    } else {
      this.placements.delete(what.overlay);
    }
    this.save();
  }

  // the overlay or corner under the point with the least area, a later one on a tie
  private hovered(point: Point): { readonly what: Held; readonly bounds: Rect } | null {
    const candidates = [
      ...this.corners.map((corner) => ({ what: { corner }, bounds: corner.area() })),
      ...[...this.drawn].map(([overlay, bounds]) => ({ what: { overlay }, bounds })),
    ];
    let best: { readonly what: Held; readonly bounds: Rect } | null = null;
    for (const candidate of candidates) {
      const area = candidate.bounds.width * candidate.bounds.height;
      if (contains(candidate.bounds, point) && (best === null || area <= best.bounds.width * best.bounds.height)) {
        best = candidate;
      }
    }
    return best;
  }

  private draw(ctx: CanvasRenderingContext2D, overlay: ArrangedOverlay, at: Point): Rect | null {
    const size = overlay.render(at);
    if (size === null || size.width + size.height === 0) {
      return null;
    }
    const bounds = { ...at, ...size };
    this.drawn.set(overlay.name, bounds);
    if (this.managing) {
      const dragged = this.held !== null && "overlay" in this.held.what && this.held.what.overlay === overlay.name;
      outline(ctx, bounds, dragged ? COLORS.dragged : COLORS.outline);
    }
    return bounds;
  }

  // a corner's area, filled while the pointer is on it or an overlay is dragged, and outlined as movable
  private drawCorner(ctx: CanvasRenderingContext2D, corner: SnapCorner): void {
    const area = corner.area();
    const hovered = this.pointer !== null && contains(area, this.pointer);
    const dragging = this.held !== null && "overlay" in this.held.what;
    if (hovered || dragging) {
      ctx.fillStyle = hovered ? COLORS.cornerHovered : COLORS.corner;
      ctx.fillRect(area.x, area.y, area.width, area.height);
    }
    const dragged = this.held !== null && "corner" in this.held.what && this.held.what.corner === corner;
    outline(ctx, area, dragged ? COLORS.dragged : COLORS.outline);
  }

  private positionOf(overlay: ArrangedOverlay): SnapPosition {
    return this.placements.get(overlay.name)?.position ?? overlay.position;
  }

  private cornerAt(position: SnapPosition): SnapCorner {
    return this.corners.find((corner) => corner.position === position)!;
  }

  private save(): void {
    savePlacements(this.storage, this.placements, this.corners);
  }
}

// Java's Graphics.draw of a rectangle, which covers a pixel past its width and height
function outline(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width, height);
}

function contains({ x, y, width, height }: Rect, point: Point): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}
