// how long after the last input the page stays active, past any easing or flash the input started
const ACTIVE_MS = 2000;

const INPUT_EVENTS = ["pointermove", "pointerdown", "pointerup", "wheel", "keydown", "keyup", "input", "change"];

/** Tells when the page has had no input for a while. */
export class IdlePage {
  private activeAt = 0;
  // buttons and keys held keep scrolling or turning the camera without sending events
  private pointerHeld = false;
  private readonly keysHeld = new Set<string>();

  constructor(page: EventTarget) {
    // capture, since some handlers stop events before they reach the window
    const listen = (type: string, handler: (event: Event) => void) =>
      page.addEventListener(type, handler, { capture: true, passive: true });
    for (const type of [...INPUT_EVENTS, "resize", "focus"]) {
      listen(type, () => (this.activeAt = performance.now()));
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

  /** Returns whether the page is idle at the time. Being busy (e.g. playing) counts as input. Call it every frame. */
  isIdle(now: number, busy: boolean): boolean {
    if (busy || this.pointerHeld || this.keysHeld.size > 0) {
      this.activeAt = now;
    }
    return now - this.activeAt >= ACTIVE_MS;
  }
}
