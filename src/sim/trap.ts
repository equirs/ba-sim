import type { Tile } from "./tile";

export const MAX_TRAP_CHARGES = 2;

export class Trap {
  charges = MAX_TRAP_CHARGES;

  constructor(
    readonly name: string,
    readonly tile: Tile,
  ) {}

  get needsRepair(): boolean {
    return this.charges < MAX_TRAP_CHARGES;
  }
}
