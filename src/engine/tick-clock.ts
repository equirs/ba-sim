export const TICK_MS = 600;

// ticks to run in one update before skipping ahead, e.g. after the tab was in the background
const MAX_CATCH_UP = 5;

/** Runs game ticks on a fixed real-time interval, driven by animation frame timestamps. */
export class TickClock {
  private lastTickAt: number | null = null;

  constructor(
    private readonly onTick: () => void,
    private readonly tickMs = TICK_MS,
  ) {}

  update(now: number): void {
    if (this.lastTickAt === null) {
      this.lastTickAt = now;
      return;
    }
    let ran = 0;
    while (now - this.lastTickAt >= this.tickMs) {
      if (ran === MAX_CATCH_UP) {
        this.lastTickAt = now;
        return;
      }
      this.onTick();
      this.lastTickAt += this.tickMs;
      ran++;
    }
  }

  /** Returns how far the current tick has progressed, from 0 to 1. */
  progress(now: number): number {
    if (this.lastTickAt === null) {
      return 0;
    }
    return Math.min(Math.max((now - this.lastTickAt) / this.tickMs, 0), 1);
  }
}
