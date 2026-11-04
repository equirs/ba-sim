import type { TickClock } from "../engine/tick-clock";
import type { Timeline } from "../timeline";
import { isTextField, required } from "./dom";

/**
 * Binds play/pause, single-tick steps and the scrubber. Ctrl+Space toggles play and Ctrl with the left and right arrows
 * steps, from anywhere on the page but text fields, since the plain keys turn the camera and type in chat as in game.
 * Stepping or scrubbing pauses first.
 */
export class TimelineControls {
  private readonly play: HTMLButtonElement;
  private readonly scrubber: HTMLInputElement;
  private readonly position: HTMLElement;
  private readonly total: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
    private readonly clock: TickClock,
  ) {
    this.play = required(root, "[data-timeline=play]");
    this.scrubber = required(root, "[data-timeline=scrubber]");
    this.position = required(root, "[data-timeline=position]");
    this.total = required(root, "[data-timeline=total]");
    this.play.addEventListener("click", () => this.togglePlay());
    required(root, "[data-timeline=back]").addEventListener("click", () => this.step(-1));
    required(root, "[data-timeline=forward]").addEventListener("click", () => this.step(1));
    const copy = required<HTMLButtonElement>(root, "[data-timeline=copy-script]");
    copy.addEventListener("click", () => void copyScript(copy, timeline));
    this.scrubber.addEventListener("input", () => {
      this.pause();
      timeline.seek(Number(this.scrubber.value));
    });
    // capture runs before the focused element sees the key, so the shortcuts work wherever focus is
    window.addEventListener("keydown", (event) => this.onKeyDown(event), { capture: true });
    window.addEventListener("keyup", (event) => swallowShortcut(event), { capture: true });
  }

  update(): void {
    const { ticks } = this.timeline.game;
    const latest = this.timeline.latestTick;
    this.play.textContent = this.clock.isPaused ? "Play" : "Pause";
    this.scrubber.max = String(Math.max(latest, ticks));
    this.scrubber.value = String(ticks);
    this.position.textContent = String(ticks);
    this.total.textContent = String(latest);
    this.total.classList.toggle("timeline__total--cleared", this.timeline.allRunnersDead);
  }

  private togglePlay(): void {
    this.clock.setPaused(!this.clock.isPaused, performance.now());
  }

  private pause(): void {
    if (!this.clock.isPaused) {
      this.clock.setPaused(true, performance.now());
    }
  }

  private step(direction: 1 | -1): void {
    this.pause();
    if (direction === 1) {
      this.timeline.step();
    } else {
      this.timeline.seek(this.timeline.game.ticks - 1);
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!swallowShortcut(event)) {
      return;
    }
    // holding Space would toggle play on every repeat
    if (event.key === " " && !event.repeat) {
      this.togglePlay();
    } else if (event.key === "ArrowLeft") {
      this.step(-1);
    } else if (event.key === "ArrowRight") {
      this.step(1);
    }
  }
}

// how long the copy button shows the result
const COPIED_MS = 1500;

async function copyScript(button: HTMLButtonElement, timeline: Timeline): Promise<void> {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(timeline.scriptSource());
    button.textContent = "Copied";
  } catch (error) {
    // e.g. a page served over plain HTTP from another machine, which has no clipboard access
    console.error("Copying the script failed", error);
    button.textContent = "Copy failed";
  }
  setTimeout(() => (button.textContent = label), COPIED_MS);
}

const SHORTCUT_KEYS = new Set([" ", "ArrowLeft", "ArrowRight"]);

/**
 * Stops a shortcut from reaching the focused control (e.g. Space pressing a button, which happens on key up) and
 * returns whether it was one. Text fields keep these keys for typing.
 */
function swallowShortcut(event: KeyboardEvent): boolean {
  if (!event.ctrlKey || !SHORTCUT_KEYS.has(event.key) || isTextField(event.target)) {
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  return true;
}
