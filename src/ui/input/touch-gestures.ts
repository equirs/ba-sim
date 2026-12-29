import type { Point } from "../../render/camera";

/** How long a finger rests before it right-clicks. */
export const LONG_PRESS_MS = 400;
// how far a finger can stray and still tap
const TAP_SLOP = 12;
// how far a finger scrolls a list by one wheel notch
const SCROLL_STEP = 45;

/** What touches do to the view. Points are in the view's pixels, and times in milliseconds. */
export interface TouchActions {
  isMenuOpen(): boolean;
  /** Points at a spot as a mouse would, or at none. */
  hover(point: Point | null): void;
  tap(point: Point, time: number): void;
  /** Right-clicks, and returns false where that does nothing. */
  longPress(point: Point, time: number): boolean;
  /** Picks up what acts as soon as it's touched (e.g. a scrollbar), and returns whether there was any. */
  grab(point: Point, time: number): boolean;
  /** Picks up what a finger can drag from the point (e.g. an item), and returns whether there was any. */
  pickUp(point: Point, time: number): boolean;
  /** Moves what the finger holds. */
  carry(point: Point, time: number): void;
  drop(point: Point, time: number): void;
  /** Lets go of what the finger holds without dropping it anywhere. */
  cancelHold(): void;
  /** Scrolls the list at the point by wheel notches, and returns whether there is one. */
  scroll(point: Point, notches: number): boolean;
  dragCamera(dx: number, dy: number): void;
  magnify(factor: number): void;
}

/**
 * What the fingers are doing. "pressed" can still turn into a tap, a long press or a drag. "opened" is a finger still
 * resting after its long press, and "choosing" is one sliding over the menu.
 */
type Phase = "idle" | "pressed" | "opened" | "choosing" | "holding" | "scrolling" | "turning" | "pinching";

/**
 * Turns touches into the mouse's actions, like the mobile client: a tap left-clicks, a long press opens the right-click
 * menu, a drag turns the camera and a pinch zooms. A menu line is picked as the finger lifts, so it can slide to it.
 */
export class TouchGestures {
  private phase: Phase = "idle";
  // up to two fingers, by pointer id
  private readonly fingers = new Map<number, Point>();
  private start: { readonly point: Point; readonly time: number } = { point: { x: 0, y: 0 }, time: 0 };
  private notches = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly actions: TouchActions) {}

  down(id: number, point: Point, time: number): void {
    if (this.phase === "idle") {
      this.fingers.set(id, point);
      this.start = { point, time };
      this.begin(point, time);
    } else if (this.phase === "pressed" || this.phase === "turning") {
      this.fingers.set(id, point);
      this.enter("pinching");
    }
  }

  move(id: number, point: Point, time: number): void {
    const last = this.fingers.get(id);
    if (last === undefined) {
      return;
    }
    const span = this.span();
    this.fingers.set(id, point);
    if (distance(this.start.point, point) > TAP_SLOP) {
      this.stray();
    }
    switch (this.phase) {
      case "pressed":
      case "choosing":
        return this.actions.hover(point);
      case "holding":
        return this.actions.carry(point, time);
      case "turning":
        return this.actions.dragCamera(point.x - last.x, point.y - last.y);
      case "scrolling":
        return this.scrollTo(point);
      case "pinching":
        return this.pinch(span);
    }
  }

  up(id: number, point: Point, time: number): void {
    if (!this.fingers.delete(id)) {
      return;
    }
    const { phase } = this;
    if (phase === "pinching") {
      // the other finger goes on turning the camera
      this.enter("turning");
      return;
    }
    this.enter("idle");
    if (phase === "pressed" || (phase === "choosing" && this.actions.isMenuOpen())) {
      this.actions.tap(point, time);
    } else if (phase === "holding") {
      this.actions.drop(point, time);
    }
    this.actions.hover(null);
  }

  /** Ends every touch without acting, e.g. when the phone takes one for its own gesture. */
  cancel(): void {
    if (this.phase === "holding") {
      this.actions.cancelHold();
    }
    this.fingers.clear();
    this.enter("idle");
    this.actions.hover(null);
  }

  private begin(point: Point, time: number): void {
    if (this.actions.isMenuOpen()) {
      this.enter("choosing");
    } else if (this.actions.grab(point, time)) {
      this.enter("holding");
    } else {
      this.enter("pressed");
      this.timer = setTimeout(() => {
        if (this.actions.longPress(point, time + LONG_PRESS_MS)) {
          this.enter("opened");
        }
      }, LONG_PRESS_MS);
    }
    this.actions.hover(point);
  }

  // starts a drag, or choosing from a menu the finger opened, once it moves too far for a tap
  private stray(): void {
    const { start, actions } = this;
    if (this.phase === "opened") {
      this.enter("choosing");
    }
    if (this.phase !== "pressed") {
      return;
    }
    if (actions.pickUp(start.point, start.time)) {
      this.enter("holding");
      return;
    }
    actions.hover(null);
    this.notches = 0;
    this.enter(actions.scroll(start.point, 0) ? "scrolling" : "turning");
  }

  // the list moves with the finger, so dragging up scrolls down
  private scrollTo(point: Point): void {
    const { start } = this;
    const notches = Math.trunc((start.point.y - point.y) / SCROLL_STEP);
    if (notches !== this.notches) {
      this.actions.scroll(start.point, notches - this.notches);
      this.notches = notches;
    }
  }

  private pinch(from: number): void {
    const to = this.span();
    if (from > 0 && to > 0) {
      this.actions.magnify(to / from);
    }
  }

  private enter(phase: Phase): void {
    clearTimeout(this.timer);
    this.phase = phase;
  }

  // the distance between two fingers, or 0 for one
  private span(): number {
    const [a, b] = this.fingers.values();
    return a === undefined || b === undefined ? 0 : distance(a, b);
  }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
