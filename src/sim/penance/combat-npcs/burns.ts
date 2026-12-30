const DURATION = 40;
const INTERVAL = 4;
const MAX_STACK = 5;

interface Burn {
  readonly start: number;
  /** Whether the burn started the beat, which it deals damage on at once. */
  readonly first: boolean;
}

/** The burns on a fighter or ranger, e.g. from Burning barrage. They all deal their damage on one 4-tick beat. */
export class Burns {
  private list: Burn[] = [];
  private beatStart = 0;

  /**
   * Starts a burn, unless 5 are already burning. The first starts the beat and deals damage on the same tick. The rest
   * join from the next beat, so one started on a beat deals 9 damage instead of 10.
   */
  start(tick: number): void {
    this.expire(tick);
    const first = this.list.length === 0;
    if (first) {
      this.beatStart = tick;
    }
    if (this.list.length < MAX_STACK) {
      this.list.push({ start: tick, first });
    }
  }

  /** Returns the burns' damage on the tick: 1 for each that is burning, on every beat. */
  damageOn(tick: number): number {
    this.expire(tick);
    if ((tick - this.beatStart) % INTERVAL !== 0) {
      return 0;
    }
    return this.list.filter((burn) => burn.first || burn.start < tick).length;
  }

  private expire(tick: number): void {
    this.list = this.list.filter((burn) => tick < burn.start + DURATION);
  }
}
