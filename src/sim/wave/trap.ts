import { TRAP_CHARGES } from "../scripting/module/mechanics";
import type { Tile } from "../tile";

export class Trap {
  charges = TRAP_CHARGES;
  private leftFullOn = -1;

  constructor(
    readonly name: string,
    readonly tile: Tile,
  ) {}

  get needsRepair(): boolean {
    return this.charges < TRAP_CHARGES;
  }

  spendCharge(tick: number): void {
    if (this.charges === TRAP_CHARGES) {
      this.leftFullOn = tick;
    }
    this.charges--;
  }

  /** Returns whether a repair can start, which needs the trap below full on the tick before. */
  canStartRepair(tick: number): boolean {
    return this.needsRepair && this.leftFullOn < tick;
  }
}
