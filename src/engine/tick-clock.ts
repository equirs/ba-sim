export const TICK_MS = 600;

// ticks to run in one update before skipping ahead, e.g. after the tab was in the background
const MAX_CATCH_UP = 5;

/** Runs game ticks on a fixed real-time interval, driven by animation frame timestamps. */
export class TickClock {
  private lastTickAt: number | null = null;
  private paused = false;
  // whether the paused tick shows its end at once instead of playing out
  private ended = false;

  constructor(
    private readonly onTick: () => void,
    private readonly tickMs = TICK_MS,
  ) {}

  get isPaused(): boolean {
    return this.paused;
  }

  /** Whether the clock is paused at a tick's end without playing the tick out, e.g. on a restart. */
  get isStopped(): boolean {
    return this.paused && this.ended;
  }

  /** Pauses once the current tick has played out. No tick runs after it. */
  pause(): void {
    if (!this.paused) {
      this.paused = true;
      this.ended = false;
    }
  }

  /** Pauses at the current tick's end at once, e.g. to step through ticks. */
  stop(): void {
    this.paused = true;
    this.ended = true;
  }

  /** Resumes where the clock paused, so the next tick runs once the current one has played out, or after a full tick. */
  resume(now: number, { fullTick }: { readonly fullTick: boolean }): void {
    const playedOut = this.progress(now) === 1;
    this.paused = false;
    if (fullTick) {
      this.lastTickAt = now;
    } else if (playedOut) {
      this.lastTickAt = now - this.tickMs;
    }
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

  /** Returns how far the current tick has progressed, from 0 to 1. A paused clock ends at 1. */
  progress(now: number): number {
    if (this.paused && this.ended) {
      return 1;
    }
    if (this.lastTickAt === null) {
      return 0;
    }
    return Math.min(Math.max((now - this.lastTickAt) / this.tickMs, 0), 1);
  }
}
