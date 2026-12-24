import type { Point } from "../../render/camera";

/** An outline on screen, with the label an arrow leads from, if any. */
export interface OutlinedPoint {
  readonly polygon: readonly Point[];
  readonly label: string;
  /** CSS hex. */
  readonly color: string;
}

export interface LabelPlace {
  /** The middle of the label. */
  readonly center: Point;
  readonly arrow: { readonly from: Point; readonly to: Point };
}

interface Size {
  readonly width: number;
  readonly height: number;
}

export const LABEL_HEIGHT = 20;
// the gap between a label and its target, which the arrow spans
const ARROW_LENGTH = 40;
const MARGIN = 4;

/** Returns whether any of the outline's bounds are in the view. */
export function inView(polygon: readonly Point[], view: Size): boolean {
  const { left, top, right, bottom } = boundsOf(polygon);
  return right > 0 && bottom > 0 && left < view.width && top < view.height;
}

/**
 * Returns where each outline's label goes: above its target, or below one near the view's top. A label that would cover
 * an earlier one moves further from its target. `widthOf` measures a label.
 */
export function labelPlaces(
  points: readonly OutlinedPoint[],
  view: Size,
  widthOf: (label: string) => number,
): LabelPlace[] {
  const placed: { readonly center: Point; readonly width: number }[] = [];
  return points.map(({ polygon, label }) => {
    const { left, top, right, bottom } = boundsOf(polygon);
    const width = widthOf(label);
    const middle = (left + right) / 2;
    const x = Math.min(Math.max(middle, width / 2 + MARGIN), view.width - width / 2 - MARGIN);
    const above = top - ARROW_LENGTH - LABEL_HEIGHT >= 0;
    const away = above ? -1 : 1;
    const edge = above ? top : bottom;
    let y = edge + away * (ARROW_LENGTH + LABEL_HEIGHT / 2);
    while (placed.some((other) => covers(other, { center: { x, y }, width }))) {
      y += away * LABEL_HEIGHT;
    }
    placed.push({ center: { x, y }, width });
    return {
      center: { x, y },
      arrow: { from: { x, y: y - (away * LABEL_HEIGHT) / 2 }, to: { x: middle, y: edge + away * MARGIN } },
    };
  });
}

type PlacedLabel = { readonly center: Point; readonly width: number };

function covers(a: PlacedLabel, b: PlacedLabel): boolean {
  return (
    Math.abs(a.center.x - b.center.x) < (a.width + b.width) / 2 && Math.abs(a.center.y - b.center.y) < LABEL_HEIGHT
  );
}

function boundsOf(polygon: readonly Point[]) {
  const xs = polygon.map(({ x }) => x);
  const ys = polygon.map(({ y }) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}
