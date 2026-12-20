import type { TickClock } from "../engine/tick-clock";
import { waveSeconds } from "../sim/wave/schedule";
import type { Timeline } from "../timeline";
import { copyText } from "./settings/clipboard";
import { isTextField, required } from "./dom";
import { DEATH_TICKS } from "../sim/health/land-hits";

/** How the timeline shows ticks: as tick numbers or as wave time. */
export type TickDisplay = "ticks" | "seconds";

/**
 * Binds play/pause, single-tick steps and the scrubber. Ctrl+Space toggles play and Ctrl with the left and right arrows
 * steps, from anywhere on the page but text fields, since the plain keys turn the camera and type in chat as in game.
 * Stepping or scrubbing pauses first. With "stop at wave end" set, play pauses on the wave's end tick and starts over
 * from tick 0 when resumed there, and no step goes past it.
 */
export class TimelineControls {
  private readonly play: HTMLButtonElement;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;
  private readonly scrubber: HTMLInputElement;
  private readonly position: HTMLElement;
  private readonly total: HTMLElement;
  private readonly stopAtWaveEnd: HTMLInputElement;
  private readonly tickDisplay: HTMLSelectElement;

  constructor(
    root: HTMLElement,
    settings: HTMLElement,
    private readonly timeline: Timeline,
    private readonly clock: TickClock,
  ) {
    this.stopAtWaveEnd = required(settings, "[data-setting=stop-at-wave-end]");
    this.tickDisplay = required(settings, "[data-setting=tick-display]");
    this.play = required(root, "[data-timeline=play]");
    this.scrubber = required(root, "[data-timeline=scrubber]");
    this.position = required(root, "[data-timeline=position]");
    this.total = required(root, "[data-timeline=total]");
    this.play.addEventListener("click", () => this.togglePlay());
    this.back = required(root, "[data-timeline=back]");
    this.back.addEventListener("click", () => this.step(-1));
    this.forward = required(root, "[data-timeline=forward]");
    this.forward.addEventListener("click", () => this.step(1));
    const copy = required<HTMLButtonElement>(root, "[data-timeline=copy-script]");
    copy.addEventListener("click", () => void copyText(copy, () => timeline.scriptSource()));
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
    this.back.disabled = ticks === 0;
    this.forward.disabled = this.endStopsSteps();
    this.scrubber.max = String(Math.max(latest, ticks));
    this.scrubber.value = String(ticks);
    const display = this.tickDisplay.value as TickDisplay;
    this.position.textContent = tickLabel(ticks, display);
    this.total.textContent = tickLabel(latest, display);
    this.total.classList.toggle("timeline__total--cleared", this.timeline.cleared);
  }

  /** Plays a tick, pausing on the wave's end tick if set to stop there, or once a death fails the wave. */
  playTick(): void {
    this.timeline.step();
    if (this.atWaveEnd()) {
      this.pause();
    }
  }

  private togglePlay(): void {
    if (this.clock.isPaused && this.atWaveEnd()) {
      this.timeline.seek(0);
    }
    this.clock.setPaused(!this.clock.isPaused, performance.now());
  }

  // a shown tick past the end counts too, e.g. after stepping there by hand. A death stops the wave once its animation
  // plays, whatever the setting
  private atWaveEnd(): boolean {
    const { ticks, waveEndTick, failedOn } = this.timeline.game;
    if (failedOn !== null && ticks >= failedOn + DEATH_TICKS) {
      return true;
    }
    return this.stopAtWaveEnd.checked && waveEndTick !== null && ticks >= waveEndTick;
  }

  private endStopsSteps(): boolean {
    return this.stopAtWaveEnd.checked && this.atWaveEnd();
  }

  private pause(): void {
    if (!this.clock.isPaused) {
      this.clock.setPaused(true, performance.now());
    }
  }

  private step(direction: 1 | -1): void {
    this.pause();
    if (direction === 1) {
      if (!this.endStopsSteps()) {
        this.timeline.step();
      }
    } else if (this.timeline.game.ticks > 0) {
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

/** Returns the tick as the timeline shows it, e.g. "125" or "75.0". Wave time never shows minutes. */
export function tickLabel(tick: number, display: TickDisplay): string {
  return display === "seconds" ? `${waveSeconds(tick).toFixed(1)}` : String(tick);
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
