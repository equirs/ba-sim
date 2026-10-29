import type { Command } from "../sim/commands";

/**
 * Times the clicks behind recorded commands, e.g. a script's, so they can be shown as they would have been made. The
 * commands a tick will replay are clicked in order, spread evenly across the tick before it.
 */
export class ReplayedClicks {
  private tick = -1;
  private clickedCount = 0;
  private commands: readonly Command[] = [];

  /** The commands clicked so far for the next tick. */
  get clicked(): readonly Command[] {
    return this.commands.slice(0, this.clickedCount);
  }

  /** Returns the commands whose clicks fall due by the progress through the tick, each once. */
  update(tick: number, progress: number, upcoming: readonly Command[]): Command[] {
    if (tick !== this.tick || upcoming !== this.commands) {
      this.tick = tick;
      this.commands = upcoming;
      this.clickedCount = 0;
    }
    const due = Math.min(upcoming.length, Math.floor(progress * upcoming.length) + 1);
    const clicks = upcoming.slice(this.clickedCount, due);
    this.clickedCount = Math.max(this.clickedCount, due);
    return clicks;
  }
}
