import type { TickClock } from "../engine/tick-clock";
import type { Timeline } from "../timeline";
import { required } from "./dom";

/**
 * Binds play/pause, single-tick steps and the scrubber. Space toggles play and the left and right arrows step, from
 * anywhere on the page but text fields. Stepping or scrubbing pauses first.
 */
export class TimelineControls {
  private readonly play: HTMLButtonElement;
  private readonly scrubber: HTMLInputElement;
  private readonly position: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly timeline: Timeline,
    private readonly clock: TickClock,
  ) {
    this.play = required(root, "[data-timeline=play]");
    this.scrubber = required(root, "[data-timeline=scrubber]");
    this.position = required(root, "[data-timeline=position]");
    this.play.addEventListener("click", () => this.togglePlay());
    required(root, "[data-timeline=back]").addEventListener("click", () => this.step(-1));
    required(root, "[data-timeline=forward]").addEventListener("click", () => this.step(1));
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
    this.position.textContent = `${ticks} / ${latest}`;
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

// up and down do nothing, but are kept from scrolling the page or changing a focused select
const SHORTCUT_KEYS = new Set([" ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);

/**
 * Stops a shortcut key from reaching the focused control (e.g. Space pressing a button, which happens on key up) and
 * returns whether it was one. Text fields keep these keys for typing.
 */
function swallowShortcut(event: KeyboardEvent): boolean {
  if (!SHORTCUT_KEYS.has(event.key) || isTextField(event.target)) {
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  return true;
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type === "text");
}
