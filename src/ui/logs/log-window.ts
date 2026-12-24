import type { LogEntry, WaveLog } from "../../sim/log/wave-log";
import { waveSeconds } from "../../sim/wave/schedule";
import type { Timeline } from "../../timeline";
import { browserStorage } from "../dom";
import { LogFilters } from "./log-filters";
import styles from "./log-window.css?inline";

// one window, which opening it again reuses
const LOG_WINDOW = "ba-sim-logs";
const LOG_FEATURES = "popup,width=480,height=720";

/** The window that lists everything that happened in the wave, tick by tick, and follows the shown tick. */
export class LogWindow {
  private popup: Window | null = null;
  private readonly filters = new LogFilters(browserStorage(), () => this.scrollToShown());
  private readonly list = document.createElement("main");
  private sections: HTMLElement[] = [];
  private log: WaveLog | null = null;
  private listed = 0;
  private shownTick: number | null = null;

  /** Takes the button that opens the window. */
  constructor(
    button: HTMLButtonElement,
    private readonly timeline: Timeline,
  ) {
    button.addEventListener("click", () => this.open());
    // this page fills the window, so it would freeze once this page is gone
    window.addEventListener("pagehide", () => this.popup?.close());
  }

  /** Lists what happened since the last call, and scrolls to the shown tick when it changes. Call it every frame. */
  update(): void {
    if (this.popup === null) {
      return;
    }
    if (this.popup.closed) {
      this.popup = null;
      return;
    }
    const { log, game } = this.timeline;
    if (log !== this.log) {
      this.log = log;
      this.listed = 0;
      this.sections = [];
      this.shownTick = null;
      this.list.replaceChildren();
    }
    if (this.listed < log.entries.length) {
      log.entries.slice(this.listed).forEach((entry) => this.sectionOf(entry.tick).append(entryLine(entry)));
      this.listed = log.entries.length;
    }
    if (game.ticks !== this.shownTick) {
      this.show(game.ticks);
    }
  }

  private open(): void {
    const popup = window.open("", LOG_WINDOW, LOG_FEATURES);
    if (popup === null) {
      return;
    }
    if (popup !== this.popup) {
      this.fill(popup);
    }
    popup.focus();
  }

  private fill(popup: Window): void {
    const style = document.createElement("style");
    style.textContent = styles;
    popup.document.head.replaceChildren(style);
    popup.document.title = "Logs";
    popup.document.body.replaceChildren(...this.filters.elements, this.list);
    this.popup = popup;
    // lists the wave again, at the shown tick
    this.log = null;
  }

  private show(tick: number): void {
    this.sections[this.shownTick ?? -1]?.removeAttribute("data-shown");
    this.shownTick = tick;
    const section = this.sectionOf(tick);
    section.setAttribute("data-shown", "");
    this.scrollToShown();
  }

  private scrollToShown(): void {
    this.sections[this.shownTick ?? -1]?.scrollIntoView();
  }

  // adds the sections up to the tick's, since nothing may have happened on some ticks
  private sectionOf(tick: number): HTMLElement {
    while (this.sections.length <= tick) {
      const section = document.createElement("section");
      const heading = document.createElement("h2");
      const added = this.sections.length;
      heading.textContent = `Tick ${added} (${waveSeconds(added).toFixed(1)})`;
      section.append(heading);
      this.sections.push(section);
      this.list.append(section);
    }
    return this.sections[tick]!;
  }
}

function entryLine({ who, group, text, kind }: LogEntry): HTMLElement {
  const line = document.createElement("p");
  line.dataset.kind = kind;
  line.dataset.group = group;
  const name = document.createElement("b");
  name.textContent = who;
  line.append(name, ` ${text}`);
  return line;
}
