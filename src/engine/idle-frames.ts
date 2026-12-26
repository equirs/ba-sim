// how long after the last input the page still draws every frame, past any easing or flash the input started
const ACTIVE_MS = 2000;
// about 20 frames a second. Shy of 50ms, so a frame that comes slightly early isn't put off to the next one
const IDLE_GAP_MS = 45;

const INPUT_EVENTS = ["pointermove", "pointerdown", "pointerup", "wheel", "keydown", "keyup", "input", "change"];

/**
 * Drops most frames while the wave is paused and the page gets no input, to save battery. The idle frames keep
 * animated textures moving and pick up changes made without input (e.g. by the script editor's window).
 */
export class IdleFrames {
  private activeAt = 0;
  private drawnAt = 0;
  // buttons and keys held keep scrolling or turning the camera without sending events
  private pointerHeld = false;
  private readonly keysHeld = new Set<string>();

  constructor(page: EventTarget) {
    // capture, since some handlers stop events before they reach the window
    const listen = (type: string, handler: (event: Event) => void) =>
      page.addEventListener(type, handler, { capture: true, passive: true });
    for (const type of [...INPUT_EVENTS, "resize", "focus"]) {
      listen(type, () => this.wake());
    }
    listen("pointerdown", () => (this.pointerHeld = true));
    listen("pointerup", () => (this.pointerHeld = false));
    listen("pointercancel", () => (this.pointerHeld = false));
    listen("keydown", (event) => this.keysHeld.add((event as KeyboardEvent).code));
    listen("keyup", (event) => this.keysHeld.delete((event as KeyboardEvent).code));
    // keys and buttons released while another window has focus never send their event
    listen("blur", () => {
      this.pointerHeld = false;
      this.keysHeld.clear();
    });
  }

  /** Returns whether to draw the frame at the time. Call it once for each frame. */
  draws(now: number, busy: boolean): boolean {
    if (busy || this.pointerHeld || this.keysHeld.size > 0) {
      this.activeAt = now;
    }
    if (now - this.activeAt >= ACTIVE_MS && now - this.drawnAt < IDLE_GAP_MS) {
      return false;
    }
    this.drawnAt = now;
    return true;
  }

  private wake(): void {
    this.activeAt = performance.now();
  }
}

/** Draws the page's frames from now on: all of them while it is busy (e.g. playing), and fewer once it goes idle. */
export function runFrames(draw: (now: number) => void, isBusy: () => boolean): void {
  const idle = new IdleFrames(window);
  const frame = (now: number) => {
    if (idle.draws(now, isBusy())) {
      draw(now);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
