// spec energy comes back 10% every 30 seconds
const REGEN_TICKS = 50;
const REGEN = 10;
const FULL = 100;

/** A player's special attack energy, in percent, and whether the spec bar is lit. */
export class SpecialAttack {
  /** BA fills it at every wave start. */
  energy = FULL;
  armed = false;

  /** Regains energy on the ticks it comes back, counted from the wave's start (unverified). */
  regenerate(tick: number): void {
    if (tick % REGEN_TICKS === 0) {
      this.energy = Math.min(this.energy + REGEN, FULL);
    }
  }

  /** Uses the energy for a spec of the cost if the bar is lit and there is enough. Returns whether it did. */
  use(cost: number | null): boolean {
    if (!this.armed || cost === null || this.energy < cost) {
      return false;
    }
    this.armed = false;
    this.energy -= cost;
    return true;
  }
}
