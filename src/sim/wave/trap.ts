import type { Tile } from "../tile";

export const MAX_TRAP_CHARGES = 2;

export class Trap {
  charges = MAX_TRAP_CHARGES;
  private leftFullOn = -1;

  constructor(
    readonly name: string,
    readonly tile: Tile,
  ) {}

  get needsRepair(): boolean {
    return this.charges < MAX_TRAP_CHARGES;
  }

  /** Removes a charge. */
  spendCharge(tick: number): void {
    if (this.charges === MAX_TRAP_CHARGES) {
      this.leftFullOn = tick;
    }
    this.charges--;
  }

  /** Returns whether a repair can start, which needs the trap below full on the tick before. */
  canStartRepair(tick: number): boolean {
    return this.needsRepair && this.leftFullOn < tick;
  }
}
