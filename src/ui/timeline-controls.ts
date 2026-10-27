import type { TickClock } from "../engine/tick-clock";
import type { Timeline } from "../timeline";
import { required } from "./dom";

/**
 * Binds play/pause, single-tick steps and the scrubber. Space toggles play, and the arrow keys step while paused.
 * Stepping or scrubbing pauses first.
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
    // clicking a button shouldn't focus it, so the keyboard shortcuts keep working afterwards
    for (const button of root.querySelectorAll("button")) {
      button.addEventListener("mousedown", (event) => event.preventDefault());
    }
    this.scrubber.addEventListener("input", () => {
      this.pause();
      timeline.seek(Number(this.scrubber.value));
    });
    document.addEventListener("keydown", (event) => this.onKey(event));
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

  private onKey(event: KeyboardEvent): void {
    // form controls keep their own keys, e.g. Space presses a focused button
    if (event.target instanceof Element && event.target.closest("input, select, textarea, button") !== null) {
      return;
    }
    const actions: Record<string, () => void> = {
      " ": () => this.togglePlay(),
      ArrowLeft: () => this.step(-1),
      ArrowRight: () => this.step(1),
    };
    const action = actions[event.key];
    if (action !== undefined) {
      event.preventDefault();
      action();
    }
  }
}
