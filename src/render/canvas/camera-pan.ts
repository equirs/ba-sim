import { cssScale } from "../css-scale";
import type { Camera, Point } from "../camera";

const MIDDLE_BUTTON = 1;
// the middle button's bit in a pointer event's `buttons`
const MIDDLE_BUTTON_HELD = 4;
// seconds of play after a drag before the pan eases back to the followed point
const RECENTER_DELAY = 3;
// how fast it eases back: the gap shrinks by e every this many seconds
const RECENTER_SECONDS = 0.7;
// a gap below this many tiles snaps shut
const SETTLED = 0.01;

/**
 * Pans the top-down camera while the middle mouse button is held, dragging the map with the pointer. The view stays on
 * the panned spot until it eases back to the followed point.
 */
export class CameraPan {
  private last: { x: number; y: number } | null = null;
  // seconds of play since the last drag
  private idle = 0;
  // the followed point last frame
  private lastTarget: Point | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly camera: Camera,
  ) {
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button === MIDDLE_BUTTON) {
        // stops the browser's autoscroll
        event.preventDefault();
        this.last = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      }
    });
    canvas.addEventListener("pointerup", (event) => {
      if ((event.buttons & MIDDLE_BUTTON_HELD) === 0) {
        this.last = null;
      }
    });
    canvas.addEventListener("pointermove", (event) => {
      // pointerup only reports the last button released, so it can miss the middle button when another is held
      if ((event.buttons & MIDDLE_BUTTON_HELD) === 0) {
        this.last = null;
      }
      if (this.last !== null) {
        const scale = cssScale(canvas);
        this.drag((event.clientX - this.last.x) / scale.x, (event.clientY - this.last.y) / scale.y);
        this.last = { x: event.clientX, y: event.clientY };
      }
    });
  }

  /** Pans by a drag of the given canvas pixels. */
  drag(dx: number, dy: number): void {
    this.idle = 0;
    this.camera.pan(dx, dy);
  }

  /**
   * Eases a held view back to the followed point over the seconds of play, once a drag has been over a while. Call it
   * every frame, with no seconds while paused. The view moves with the point while the gap to it shrinks, so it keeps
   * up with a moving player and follows exactly once the gap closes.
   */
  recenter(seconds: number, target: Point): void {
    const { held } = this.camera;
    const last = this.lastTarget ?? target;
    this.lastTarget = target;
    if (this.last !== null || held === null) {
      return;
    }
    this.idle += seconds;
    if (this.idle <= RECENTER_DELAY) {
      return;
    }
    const kept = Math.exp(-Math.min(seconds, this.idle - RECENTER_DELAY) / RECENTER_SECONDS);
    const [x, y] = [(held.x - last.x) * kept, (held.y - last.y) * kept];
    this.camera.held = Math.hypot(x, y) < SETTLED ? null : { x: target.x + x, y: target.y + y };
  }
}
