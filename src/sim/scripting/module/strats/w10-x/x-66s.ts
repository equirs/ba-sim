import type { PlayerApi } from "../../core/api";
import { TICK } from "../../core/time";

// W10 X 66s. Whether the reserves keep the 66.0 plan's times.

// wave 10's first reserve, after the 4 healers of the first spawns
const FIRST_RESERVE = 5;
// the 36s, 42s and 48s come out a tick after the 18s, 12s and 6s die on 36.0, 42.0 and 48.0
const RESERVES_OUT = [36.6, 42.6, 48.6];

/**
 * Returns whether fewer of the 36s, 42s and 48s are out than are due by now. Behind them, the team ends like X 69s,
 * shooting through the main's later stall (user).
 *
 * @example
 * ```ts
 * const shots = [55.8, 58.8, 61.8];
 * yield* sixtySixReservesBehind(d) ? shootDuringStall(d, WEST_LAUNCHER) : shootOnTimes(d, WEST_LAUNCHER, shots);
 * ```
 */
export function sixtySixReservesBehind(p: PlayerApi): boolean {
  const due = RESERVES_OUT.filter((at) => p.time >= at - TICK / 2).length;
  return p.game.healersOut < FIRST_RESERVE - 1 + due;
}
