// a penance healer's spray poisons at this severity: 2 damage for five hits, then 1 for five
export const HEALER_POISON = 10;
export const HIT_INTERVAL = 30;
// the first hit lands 31 ticks after the spray
const FIRST_HIT_DELAY = 31;

/**
 * A player's poison, as OSRS runs it: each hit deals the severity / 5 rounded up and lowers the severity by 1, which
 * cures it at 0.
 */
export class PlayerPoison {
  private severity = 0;
  private nextHitOn = 0;
  /** The tick the player was last sprayed, or -1 before the first. */
  sprayedOn = -1;

  get active(): boolean {
    return this.severity > 0;
  }

  /** Raises the severity to the given one. A poison already running keeps its hit timer. */
  poison(severity: number, tick: number): void {
    if (!this.active) {
      this.nextHitOn = tick + FIRST_HIT_DELAY;
    }
    this.severity = Math.max(this.severity, severity);
    this.sprayedOn = tick;
  }

  /** Holds a hit due on the next tick until the one after, along with the hits that follow it. */
  hold(tick: number): void {
    if (this.nextHitOn === tick + 1) {
      this.nextHitOn++;
    }
  }

  cure(): void {
    this.severity = 0;
  }

  /**
   * Returns the damage of the poison hit due by the tick, if any, and counts the hit. One that lands late, since the
   * player was busy, doesn't delay the next.
   */
  hitOn(tick: number): number | null {
    if (!this.active || tick < this.nextHitOn) {
      return null;
    }
    const damage = Math.ceil(this.severity / 5);
    this.severity--;
    this.nextHitOn += HIT_INTERVAL;
    return damage;
  }
}
