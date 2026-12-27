import type { TickClock } from "../engine/tick-clock";
import { waveSeconds } from "../sim/wave/schedule";
import type { Timeline } from "../timeline";
import { COPY_MARKS, copyText } from "./settings/clipboard";
import { isTextField, required } from "./dom";
import type { ShownTutorial } from "../scripting/run/tutorial-log";
import type { SeatTutorials } from "./tutorials/seat-tutorials";
import { DEATH_TICKS } from "../sim/health/land-hits";

/** How the timeline shows ticks: as tick numbers or as wave time. */
export type TickDisplay = "ticks" | "seconds";

/** What the controls play. */
export interface PlayedWave {
  readonly timeline: Timeline;
  readonly clock: TickClock;
  readonly tutorials: SeatTutorials;
}

/**
 * Binds play/pause, single-tick steps and the scrubber. Ctrl+Space toggles play and Ctrl with the left and right arrows
 * steps, from anywhere on the page but text fields, since the plain keys turn the camera and type in chat as in game.
 * Stepping or scrubbing pauses first. With "stop at wave end" set, play pauses on the wave's end tick and starts over
 * from tick 0 when resumed there, and no step goes past it.
 */
export class TimelineControls {
  private readonly timeline: Timeline;
  private readonly clock: TickClock;
  private readonly tutorials: SeatTutorials;
  private readonly play: HTMLButtonElement;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;
  private readonly scrubber: HTMLInputElement;
  private readonly strip: HTMLElement;
  private readonly position: HTMLElement;
  private readonly total: HTMLElement;
  private readonly stopAtWaveEnd: HTMLInputElement;
  private readonly tickDisplay: HTMLSelectElement;

  constructor(root: HTMLElement, settings: HTMLElement, { timeline, clock, tutorials }: PlayedWave) {
    this.timeline = timeline;
    this.clock = clock;
    this.tutorials = tutorials;
    this.stopAtWaveEnd = required(settings, "[data-setting=stop-at-wave-end]");
    this.tickDisplay = required(settings, "[data-setting=tick-display]");
    this.play = required(root, "[data-timeline=play]");
    this.scrubber = required(root, "[data-timeline=scrubber]");
    this.strip = required(root, "[data-timeline=strip]");
    this.position = required(root, "[data-timeline=position]");
    this.total = required(root, "[data-timeline=total]");
    this.play.addEventListener("click", () => this.togglePlay());
    this.back = required(root, "[data-timeline=back]");
    this.back.addEventListener("click", () => this.step(-1));
    this.forward = required(root, "[data-timeline=forward]");
    this.forward.addEventListener("click", () => this.step(1));
    const copy = required<HTMLButtonElement>(root, "[data-timeline=copy-script]");
    copy.addEventListener("click", () => void copyText(copy, () => timeline.scriptSource(), COPY_MARKS));
    this.scrubber.addEventListener("input", () => {
      clock.stop();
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
    const last = Math.max(latest, ticks);
    this.scrubber.max = String(last);
    this.scrubber.value = String(ticks);
    this.scrubber.style.setProperty("--played", String(last === 0 ? 0 : ticks / last));
    this.showTutorials();
    const display = this.tickDisplay.value as TickDisplay;
    this.position.textContent = tickLabel(ticks, display);
    this.total.textContent = tickLabel(latest, display);
    this.total.classList.toggle("timeline__total--cleared", this.timeline.cleared);
  }

  // the strip turns yellow while a tutorial shows, and marks the ticks that have one
  private showTutorials(): void {
    this.strip.classList.toggle("timeline__strip--tutorial", this.tutorials.shown !== null);
    const marks = tutorialStrip(this.tutorials.all, Number(this.scrubber.max));
    if (this.strip.style.getPropertyValue("--tutorials") !== marks) {
      this.strip.style.setProperty("--tutorials", marks);
    }
  }

  /** Plays a tick, pausing where the wave ends or a tutorial starts if set to stop there, or once a death fails it. */
  playTick(): void {
    this.timeline.step();
    if (this.atWaveEnd() || this.tutorials.pausesHere) {
      this.clock.pause();
    }
  }

  private togglePlay(): void {
    if (!this.clock.isPaused) {
      this.clock.pause();
      return;
    }
    if (this.atWaveEnd()) {
      this.timeline.seek(0);
    }
    // the wave's first tick leaves time to click after Play
    this.clock.resume(performance.now(), { fullTick: this.timeline.game.ticks === 0 });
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

  private step(direction: 1 | -1): void {
    this.clock.stop();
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

const STRIP_GAP = "3px";

/** Returns the CSS background that marks the tutorials' ticks along a strip that ends on the latest tick. */
export function tutorialStrip(tutorials: readonly Pick<ShownTutorial, "from" | "to">[], latest: number): string {
  const shown = tutorials.filter(({ from }) => from <= latest);
  if (shown.length === 0 || latest === 0) {
    return "none";
  }
  const percent = (tick: number) => `${Number(((Math.min(tick, latest) / latest) * 100).toFixed(2))}%`;
  const stops = shown.map(({ from, to }, i) => {
    const start = percent(from);
    // a gap keeps back-to-back tutorials apart
    const end = shown[i + 1]?.from === to ? `calc(${percent(to)} - ${STRIP_GAP})` : percent(to);
    return `transparent ${start}, var(--tutorial) ${start} ${end}, transparent ${end}`;
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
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
