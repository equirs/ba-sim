import type { Command } from "../sim/commands/commands";

// how far through the tick before a click's tick its right-click menu opens, when that tick has no clicks
const EARLY_PROGRESS = 0.4;

/** A replayed click to show, or its right-click menu opened ahead of it, or closed when the click won't come. */
export interface ReplayedClick {
  readonly kind: "click" | "open" | "cancel";
  readonly command: Command;
  /** Whether a click's menu opened ahead of it. */
  readonly opened?: boolean;
}

/**
 * Times the clicks behind recorded commands, e.g. a script's, so they can be shown as they would have been made. The
 * commands a tick will replay are clicked in order, spread evenly across the tick before it. When that tick has no
 * clicks of its own, the next tick's first click opens its menu during it.
 */
export class ReplayedClicks {
  private tick = -1;
  private clickedCount = 0;
  private commands: readonly Command[] = [];
  private opened: { readonly tick: number; readonly command: Command } | null = null;

  /** The commands clicked so far for the next tick. */
  get clicked(): readonly Command[] {
    return this.commands.slice(0, this.clickedCount);
  }

  /**
   * Returns the clicks that fall due by the progress through the tick, each once. `after` holds the commands of the
   * tick after `upcoming`'s, where known.
   */
  update(
    tick: number,
    progress: number,
    upcoming: readonly Command[],
    after: readonly Command[] = [],
  ): ReplayedClick[] {
    const shown = this.cancelled(tick, upcoming, after);
    if (tick !== this.tick || upcoming !== this.commands) {
      this.tick = tick;
      this.commands = upcoming;
      this.clickedCount = 0;
    }
    const due = Math.min(upcoming.length, Math.floor(progress * upcoming.length) + 1);
    for (const command of upcoming.slice(this.clickedCount, due)) {
      const opened = this.opened?.command === command;
      this.opened = opened ? null : this.opened;
      shown.push({ kind: "click", command, opened });
    }
    this.clickedCount = Math.max(this.clickedCount, due);
    const early = after[0];
    if (this.opened === null && upcoming.length === 0 && early !== undefined && progress >= EARLY_PROGRESS) {
      this.opened = { tick, command: early };
      shown.push({ kind: "open", command: early });
    }
    return shown;
  }

  // the menu opened ahead, once its command is no longer the next click from the tick it opened on or the one after
  private cancelled(tick: number, upcoming: readonly Command[], after: readonly Command[]): ReplayedClick[] {
    const opened = this.opened;
    if (opened === null) {
      return [];
    }
    const next = tick === opened.tick ? after[0] : tick === opened.tick + 1 ? upcoming[0] : undefined;
    if (next === opened.command) {
      return [];
    }
    this.opened = null;
    return [{ kind: "cancel", command: opened.command }];
  }
}
