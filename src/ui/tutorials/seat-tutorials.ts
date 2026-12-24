import { tutorialAt, type ShownTutorial } from "../../sim/scripting/tutorial-log";
import type { Timeline } from "../../timeline";
import { required } from "../dom";

/** The tutorials of the seat you play, as the Tutorials settings show them. */
export class SeatTutorials {
  private readonly show: HTMLInputElement;
  private readonly pause: HTMLInputElement;

  constructor(
    settings: HTMLElement,
    private readonly timeline: Timeline,
  ) {
    this.show = required(settings, "[data-setting=show-tutorials]");
    this.pause = required(settings, "[data-setting=pause-on-tutorials]");
  }

  /** Returns the tutorials on the current branch, or none while they're turned off. */
  get all(): readonly ShownTutorial[] {
    return this.show.checked ? this.timeline.tutorials : [];
  }

  /** Returns the shown tick's tutorial, if any. */
  get shown(): ShownTutorial | null {
    return tutorialAt(this.all, this.timeline.game.ticks);
  }

  /** Returns whether play pauses on the shown tick, the first of a tutorial. */
  get pausesHere(): boolean {
    return this.pause.checked && this.shown?.from === this.timeline.game.ticks;
  }
}
