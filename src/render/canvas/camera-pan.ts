import { cssScale } from "../css-scale";
import type { Camera, Point } from "../camera";

const MIDDLE_BUTTON = 1;
// the middle button's bit in a pointer event's `buttons`
const MIDDLE_BUTTON_HELD = 4;
// seconds of play after a drag before the pan eases back to the followed point
const RECENTER_DELAY = 3;
// how fast it eases back: the gap shrinks by e every this many seconds
const RECENTER_SECONDS = 1;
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
        this.idle = 0;
        const scale = cssScale(canvas);
        camera.pan((event.clientX - this.last.x) / scale.x, (event.clientY - this.last.y) / scale.y);
        this.last = { x: event.clientX, y: event.clientY };
      }
    });
  }

  /** Eases a held view toward the point over the seconds of play, once a drag has been over a while. */
  recenter(seconds: number, target: Point): void {
    const { held } = this.camera;
    if (this.last !== null || held === null) {
      return;
    }
    this.idle += seconds;
    const easing = Math.min(seconds, this.idle - RECENTER_DELAY);
    if (easing <= 0) {
      return;
    }
    const kept = Math.exp(-easing / RECENTER_SECONDS);
    const [x, y] = [(held.x - target.x) * kept, (held.y - target.y) * kept];
    this.camera.held = Math.hypot(x, y) < SETTLED ? null : { x: target.x + x, y: target.y + y };
  }
}
