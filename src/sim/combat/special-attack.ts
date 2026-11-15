// spec energy comes back 10% every 30 seconds
const REGEN_TICKS = 50;
const REGEN = 10;
const FULL = 100;

/** A player's special attack energy, in percent, and whether the spec bar is lit. */
export class SpecialAttack {
  /** BA fills it at every wave start. */
  energy = FULL;
  armed = false;
  /** The tick the energy last dropped from full, which the regen timer counts from. */
  private drainedOn: number | null = null;

  /**
   * Regains energy every 50 ticks after it dropped from full. Later specs don't restart the timer, which logs show in
   * every wave with two specs.
   */
  regenerate(tick: number): void {
    if (this.energy >= FULL) {
      this.drainedOn = null;
      return;
    }
    this.drainedOn ??= tick;
    const since = tick - this.drainedOn;
    if (since > 0 && since % REGEN_TICKS === 0) {
      this.energy = Math.min(this.energy + REGEN, FULL);
    }
  }

  /** Uses the energy for a spec of the cost if the bar is lit and there is enough. Returns whether it did. */
  use(cost: number | null, tick: number): boolean {
    if (!this.armed || cost === null || this.energy < cost) {
      return false;
    }
    this.armed = false;
    if (this.energy >= FULL) {
      this.drainedOn = tick;
    }
    this.energy -= cost;
    return true;
  }
}
