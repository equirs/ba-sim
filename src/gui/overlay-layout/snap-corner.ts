import type { Point } from "../../render/camera";
import type { Size } from "../gui-canvas";
import type { Rect } from "../tabs/side-panel-layout";
import { clampToCanvas, toAbsolute, toOrigin, type Anchors, type OriginX, type OriginY } from "./anchors";

/** RuneLite's overlay positions that stack overlays in a snap corner. */
export type SnapPosition =
  "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-right" | "above-chatbox-right" | "canvas-top-right";

type Expand = "left" | "right" | "up" | "down";

// a corner's least size, with padding so part of it always takes the pointer
const LEAST_SIZE = 80;
const SIZE_PADDING = 10;
const BORDER = 5;
// the top-left corner sits below the client's mouseover text
const MOUSEOVER_TEXT = 15;

interface CornerSpec {
  readonly position: SnapPosition;
  readonly align: { readonly right?: boolean; readonly bottom?: boolean; readonly center?: boolean };
  readonly expand: Expand;
  readonly originX: OriginX;
  readonly originY: OriginY;
  readonly offset: Point;
}

// RuneLite's SnapCorners, in its order
const SPECS: readonly CornerSpec[] = [
  {
    position: "top-left",
    align: {},
    expand: "down",
    originX: "hud-left",
    originY: "hud-top",
    offset: { x: BORDER, y: BORDER + MOUSEOVER_TEXT },
  },
  {
    position: "top-center",
    align: { center: true },
    expand: "down",
    originX: "hud-center",
    originY: "top",
    offset: { x: 0, y: BORDER },
  },
  {
    position: "top-right",
    align: { right: true },
    expand: "down",
    originX: "hud-right",
    originY: "top",
    offset: { x: -BORDER, y: BORDER },
  },
  {
    position: "bottom-left",
    align: { bottom: true },
    expand: "right",
    originX: "chat-left",
    originY: "chat-top",
    offset: { x: BORDER, y: -BORDER },
  },
  {
    position: "bottom-right",
    align: { right: true, bottom: true },
    expand: "left",
    originX: "hud-right",
    originY: "hud-bottom",
    offset: { x: -BORDER, y: -BORDER },
  },
  {
    position: "above-chatbox-right",
    align: { right: true, bottom: true },
    expand: "up",
    originX: "chat-right",
    originY: "chat-top",
    offset: { x: -BORDER, y: -BORDER },
  },
  {
    position: "canvas-top-right",
    align: { right: true },
    expand: "down",
    originX: "right",
    originY: "top",
    offset: { x: 0, y: 0 },
  },
];

/**
 * A snap corner (RuneLite's SnapCorner): an anchor point that stacks overlays away from it, which can itself be
 * dragged while overlays are managed.
 */
export class SnapCorner {
  /** The anchor point, counted from the corner's origins. */
  anchor: Point;
  // the anchor and the next overlay's point on the canvas this frame
  private corner: Point = { x: 0, y: 0 };
  private next: Point = { x: 0, y: 0 };
  // the stacked overlays' size this frame and last frame
  private size: Size = { width: 0, height: 0 };
  private lastSize: Size = { width: 0, height: 0 };

  constructor(private readonly spec: CornerSpec) {
    this.anchor = spec.offset;
  }

  get position(): SnapPosition {
    return this.spec.position;
  }

  get moved(): boolean {
    return this.anchor.x !== this.spec.offset.x || this.anchor.y !== this.spec.offset.y;
  }

  reset(): void {
    this.anchor = this.spec.offset;
  }

  /** Places the anchor for the frame, kept on the canvas with the overlays stacked last frame. */
  begin(anchors: Anchors): void {
    const { originX, originY } = this.spec;
    const at = toAbsolute(this.anchor, originX, originY, anchors);
    const topLeft = this.aligned(at, this.areaSize());
    const clamped = clampToCanvas(topLeft, this.lastSize, anchors.canvas);
    this.corner = { x: at.x + clamped.x - topLeft.x, y: at.y + clamped.y - topLeft.y };
    this.next = this.corner;
    this.lastSize = this.size;
    this.size = { width: 0, height: 0 };
  }

  /** Returns where the next overlay draws, given its size last frame. */
  nextDrawPosition(size: Size): Point {
    return this.aligned(this.next, size);
  }

  /** Moves the stacking point past an overlay drawn in the corner. */
  stack({ x, y, width, height }: Rect, padding: number): void {
    const { expand } = this.spec;
    if (expand === "left") {
      this.next = { ...this.next, x: Math.min(this.next.x, x - padding) };
    } else if (expand === "right") {
      this.next = { ...this.next, x: Math.max(this.next.x, x + width + padding) };
    } else if (expand === "up") {
      this.next = { ...this.next, y: Math.min(this.next.y, y - padding) };
    } else {
      this.next = { ...this.next, y: Math.max(this.next.y, y + height + padding) };
    }
    const vertical = expand === "up" || expand === "down";
    this.size = vertical
      ? { width: Math.max(this.size.width, width), height: this.size.height + height + padding }
      : { width: this.size.width + width + padding, height: Math.max(this.size.height, height) };
  }

  /** Returns the area a dragged overlay snaps into, which grows with the overlays stacked there. */
  area(): Rect {
    const size = this.areaSize();
    return { ...this.aligned(this.corner, size), ...size };
  }

  /** Moves the anchor so the corner's area sits at the canvas point. */
  dragTo(topLeft: Point, anchors: Anchors): void {
    const { originX, originY, align } = this.spec;
    const size = this.areaSize();
    const x = topLeft.x + (align.center ? Math.trunc(size.width / 2) : align.right ? size.width : 0);
    const y = topLeft.y + (align.bottom ? size.height : 0);
    this.anchor = toOrigin({ x, y }, originX, originY, anchors);
  }

  private areaSize(): Size {
    return {
      width: Math.max(this.lastSize.width, LEAST_SIZE) + SIZE_PADDING,
      height: Math.max(this.lastSize.height, LEAST_SIZE) + SIZE_PADDING,
    };
  }

  // the top-left of a box of the size placed at the point by the corner's alignment
  private aligned({ x, y }: Point, { width, height }: Size): Point {
    const { align } = this.spec;
    return {
      x: x - (align.center ? Math.trunc(width / 2) : align.right ? width : 0),
      y: y - (align.bottom ? height : 0),
    };
  }
}

/** Returns a new set of RuneLite's seven snap corners. */
export function snapCorners(): SnapCorner[] {
  return SPECS.map((spec) => new SnapCorner(spec));
}
