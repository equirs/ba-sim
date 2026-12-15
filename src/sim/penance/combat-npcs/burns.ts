// a burn deals 10 damage over 40 ticks and up to 5 stack (OSRS Wiki); 1 damage every 4 ticks is a stand-in
const DAMAGE = 10;
const INTERVAL = 4;
const MAX_STACK = 5;

interface Burn {
  nextOn: number;
  left: number;
}

/** The burns on a fighter or ranger, e.g. from Burning barrage. */
export class Burns {
  private list: Burn[] = [];

  /** Starts a burn, unless 5 are already burning. Its first damage lands 4 ticks later. */
  start(tick: number): void {
    if (this.list.length < MAX_STACK) {
      this.list.push({ nextOn: tick + INTERVAL, left: DAMAGE });
    }
  }

  /** Returns how many burns deal their 1 damage on the tick, and drops the burns that finish. */
  tick(tick: number): number {
    const due = this.list.filter((burn) => burn.nextOn === tick);
    for (const burn of due) {
      burn.left--;
      burn.nextOn += INTERVAL;
    }
    this.list = this.list.filter((burn) => burn.left > 0);
    return due.length;
  }
}
