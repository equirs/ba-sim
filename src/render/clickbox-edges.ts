import type { Point } from "./camera";

/** An axis-aligned box in canvas pixels. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Segment {
  readonly from: Point;
  readonly to: Point;
}

// how far apart a hull edge is tested for the area beside it, in pixels
const HULL_STEP = 0.5;
// how far inside the hull those tests sit
const INSIDE = 0.25;

/**
 * Returns the border of the area the rects cover inside a convex hull, as segments, like the outline of RuneLite's
 * clickbox Area. The rects are grown to whole pixels. The hull's turns must all have a positive cross product.
 */
export function clickboxEdges(rects: readonly Rect[], hull: readonly Point[]): Segment[] {
  if (rects.length === 0 || hull.length < 3) {
    return [];
  }
  const grid = CoverGrid.of(rects);
  const clipped = grid.edges().flatMap((edge) => {
    const inside = clipToHull(edge, hull);
    return inside === null ? [] : [inside];
  });
  return [...clipped, ...hull.flatMap((from, i) => grid.coveredAlong(from, hull[(i + 1) % hull.length]!))];
}

/** Returns the rects grown out to whole pixels. */
export function wholePixels({ left, top, right, bottom }: Rect): Rect {
  return { left: Math.floor(left), top: Math.floor(top), right: Math.ceil(right), bottom: Math.ceil(bottom) };
}

// which pixels the rects cover, over the rects' bounds
class CoverGrid {
  private readonly height: number;

  private constructor(
    private readonly left: number,
    private readonly top: number,
    private readonly width: number,
    private readonly cells: Uint8Array,
  ) {
    this.height = cells.length / width;
  }

  static of(rects: readonly Rect[]): CoverGrid {
    const whole = rects.map(wholePixels);
    const left = Math.min(...whole.map((r) => r.left));
    const top = Math.min(...whole.map((r) => r.top));
    const width = Math.max(...whole.map((r) => r.right)) - left;
    const height = Math.max(...whole.map((r) => r.bottom)) - top;
    // a 2D difference array: each rect adds 1 at two corners and subtracts at the others, and prefix sums count
    const counts = new Int32Array((width + 1) * (height + 1));
    const at = (x: number, y: number) => (y - top) * (width + 1) + (x - left);
    for (const r of whole) {
      counts[at(r.left, r.top)]! += 1;
      counts[at(r.right, r.top)]! -= 1;
      counts[at(r.left, r.bottom)]! -= 1;
      counts[at(r.right, r.bottom)]! += 1;
    }
    const cells = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * (width + 1) + x;
        counts[i]! += (x > 0 ? counts[i - 1]! : 0) + (y > 0 ? counts[i - width - 1]! : 0);
        counts[i]! -= x > 0 && y > 0 ? counts[i - width - 2]! : 0;
        cells[y * width + x] = counts[i]! > 0 ? 1 : 0;
      }
    }
    return new CoverGrid(left, top, width, cells);
  }

  covers({ x, y }: Point): boolean {
    return this.cell(Math.floor(x) - this.left, Math.floor(y) - this.top);
  }

  // the lines between covered and uncovered pixels, each run of them merged into one segment
  edges(): Segment[] {
    const { left, top, width, height } = this;
    const cell = (x: number, y: number) => this.cell(x, y);
    const segments: Segment[] = [];
    for (let y = 0; y <= height; y++) {
      runs(
        width,
        (x) => cell(x, y - 1) !== cell(x, y),
        (from, to) => {
          segments.push({ from: { x: left + from, y: top + y }, to: { x: left + to, y: top + y } });
        },
      );
    }
    for (let x = 0; x <= width; x++) {
      runs(
        height,
        (y) => cell(x - 1, y) !== cell(x, y),
        (from, to) => {
          segments.push({ from: { x: left + x, y: top + from }, to: { x: left + x, y: top + to } });
        },
      );
    }
    return segments;
  }

  // whether the pixel at a column and row of the grid is covered
  private cell(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height && this.cells[y * this.width + x] === 1;
  }

  // the parts of a hull edge with covered pixels just inside the hull
  coveredAlong(from: Point, to: Point): Segment[] {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy);
    if (length === 0) {
      return [];
    }
    // this side has a positive cross product, so it is inside the hull
    const inward = { x: (-dy / length) * INSIDE, y: (dx / length) * INSIDE };
    const steps = Math.ceil(length / HULL_STEP);
    const point = (step: number) => ({ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps });
    const segments: Segment[] = [];
    runs(
      steps,
      (step) => {
        const mid = point(step + 0.5);
        return this.covers({ x: mid.x + inward.x, y: mid.y + inward.y });
      },
      (start, end) => segments.push({ from: point(start), to: point(end) }),
    );
    return segments;
  }
}

// calls back with each run of indexes from 0 to count where the test holds, as [from, to)
function runs(count: number, holds: (i: number) => boolean, run: (from: number, to: number) => void): void {
  let start = -1;
  for (let i = 0; i <= count; i++) {
    const inRun = i < count && holds(i);
    if (inRun && start < 0) {
      start = i;
    } else if (!inRun && start >= 0) {
      run(start, i);
      start = -1;
    }
  }
}

// cuts the segment to the hull, or returns null when none of it is inside
function clipToHull(segment: Segment, hull: readonly Point[]): Segment | null {
  const { from, to } = segment;
  let [enter, leave] = [0, 1];
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!;
    const b = hull[(i + 1) % hull.length]!;
    const start = cross(a, b, from);
    const change = cross(a, b, to) - start;
    if (change === 0) {
      if (start < 0) {
        return null;
      }
      continue;
    }
    const t = -start / change;
    if (change > 0) {
      enter = Math.max(enter, t);
    } else {
      leave = Math.min(leave, t);
    }
  }
  if (enter >= leave) {
    return null;
  }
  const along = (t: number) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  return { from: along(enter), to: along(leave) };
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}
