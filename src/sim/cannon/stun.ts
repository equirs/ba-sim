const STUN_TICKS = 10;

/**
 * A blue egg's stun. It freezes an NPC from the tick after the egg lands, and the NPC can't be targeted or hit until
 * it ends.
 */
export class Stun {
  private lastTick = -1;

  /** Starts a stun for an egg that landed on the tick, and returns how many ticks it lasts. */
  start(landedOn: number): number {
    this.lastTick = landedOn + STUN_TICKS;
    return STUN_TICKS;
  }

  holds(tick: number): boolean {
    return tick <= this.lastTick;
  }
}
