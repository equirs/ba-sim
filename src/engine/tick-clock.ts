export const TICK_MS = 600;

// ticks to run in one update before skipping ahead, e.g. after the tab was in the background
const MAX_CATCH_UP = 5;

/** Runs game ticks on a fixed real-time interval, driven by animation frame timestamps. */
export class TickClock {
  private lastTickAt: number | null = null;
  private paused = false;

  constructor(
    private readonly onTick: () => void,
    private readonly tickMs = TICK_MS,
  ) {}

  get isPaused(): boolean {
    return this.paused;
  }

  /** Pauses or resumes. A resumed clock waits a full tick before the next one. */
  setPaused(paused: boolean, now: number): void {
    this.paused = paused;
    this.lastTickAt = now;
  }

  update(now: number): void {
    if (this.paused) {
      return;
    }
    if (this.lastTickAt === null) {
      this.lastTickAt = now;
      return;
    }
    let ran = 0;
    // a tick can pause the clock (e.g. at the wave's end)
    while (!this.paused && now - this.lastTickAt >= this.tickMs) {
      if (ran === MAX_CATCH_UP) {
        this.lastTickAt = now;
        return;
      }
      this.onTick();
      this.lastTickAt += this.tickMs;
      ran++;
    }
  }

  /** Returns the milliseconds since the last tick, or 0 while paused, so a paused wave reads the tick's time. */
  msSinceTick(now: number): number {
    return this.paused ? 0 : this.progress(now) * this.tickMs;
  }

  /** Returns how far the current tick has progressed, from 0 to 1. A paused clock shows the tick's end. */
  progress(now: number): number {
    if (this.paused) {
      return 1;
    }
    if (this.lastTickAt === null) {
      return 0;
    }
    return Math.min(Math.max((now - this.lastTickAt) / this.tickMs, 0), 1);
  }
}
