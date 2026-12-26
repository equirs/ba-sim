const WINDOW_MS = 1000;

/** Measures frames per second over the last second, or between the last two frames when they are further apart. */
export class FpsMeter {
  private readonly frames: number[] = [];

  /** Counts a frame drawn at the time. */
  add(now: number): void {
    this.frames.push(now);
    while (this.frames.length > 2 && this.frames[0]! < now - WINDOW_MS) {
      this.frames.shift();
    }
  }

  get fps(): number {
    const { frames } = this;
    return frames.length < 2 ? 0 : Math.round(((frames.length - 1) * 1000) / (frames.at(-1)! - frames[0]!));
  }
}
