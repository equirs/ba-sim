const STUN_TICKS = 10;

/**
 * A blue egg's stun. It freezes an NPC from the tick after the egg lands, and the NPC can't be targeted or hit until
 * it ends.
 */
export class Stun {
  private lastTick = -1;
  private landed = -1;

  /** The tick the stunning egg landed, or -1 before any stun. */
  get landedOn(): number {
    return this.landed;
  }

  /** Starts a stun for an egg that landed on the tick, and returns how many ticks it lasts. */
  start(landedOn: number): number {
    this.landed = landedOn;
    this.lastTick = landedOn + STUN_TICKS;
    return STUN_TICKS;
  }

  holds(tick: number): boolean {
    return tick <= this.lastTick;
  }
}
