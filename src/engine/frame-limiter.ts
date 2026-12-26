/** Picks which of the browser's frames to draw, so they average a limit in frames per second. */
export class FrameLimiter {
  private dueAt = Infinity;
  private drawnAt = -Infinity;

  /** Returns whether to draw the frame at the time, given the limit or null for none. Call it once for each frame. */
  draws(now: number, limit: number | null): boolean {
    if (limit === null) {
      this.dueAt = Infinity;
      this.drawnAt = now;
      return true;
    }
    const gap = 1000 / limit;
    // a raised limit applies at once, rather than after the old one's gap
    const due = Math.min(this.dueAt, this.drawnAt + gap);
    if (now < due) {
      return false;
    }
    // counts from when the frame was due, so late frames don't lower the average. Never in the past, which would let
    // frames bunch up after a long gap
    this.dueAt = Math.max(due + gap, now);
    this.drawnAt = now;
    return true;
  }
}
