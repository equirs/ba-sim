import { TRAP_CHARGES } from "../sim/scripting/module/mechanics";
import type { Trap } from "../sim/wave/trap";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";

export interface TrapOutline {
  readonly tile: Tile;
  readonly color: string;
}

/** Returns an outline for each trap that has lost charges: red at 0 charges, and yellow otherwise. */
export function trapOutlines(traps: Readonly<Record<string, Pick<Trap, "tile" | "charges">>>): TrapOutline[] {
  return Object.values(traps)
    .filter((trap) => trap.charges < TRAP_CHARGES)
    .map((trap) => ({ tile: trap.tile, color: trap.charges === 0 ? PALETTE.trapBroken : PALETTE.trapDamaged }));
}
