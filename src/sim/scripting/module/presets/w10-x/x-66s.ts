import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { heardChat } from "../../utils/calls/chat-calls";
import { SPAWN_INTERVAL_SECONDS } from "../../mechanics";

// W10 X 66s. Whether the reserves keep the 66.0 plan's times.

// wave 10's first reserve, after the 4 healers of the first spawns
const FIRST_RESERVE = 5;
// the 36s, 42s and 48s come out a tick after the 18s, 12s and 6s die on 36.0, 42.0 and 48.0
const RESERVES_OUT = [36.6, 42.6, 48.6];
// a fresh spawn picks a target a tick after it spawns
const PICK_TICKS = 2;

/**
 * Returns whether fewer of the 36s, 42s and 48s are out than are due by now. Behind them, the team ends like X 69s,
 * shooting through the main's later stall.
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

/**
 * Returns the next spawn of a reserve that missed the team's lures: after the healer's "54sp", or a 60s after the "no
 * 42" call, which leaves the defender keeping the 48s off by the launcher. The main lures every late reserve after a
 * "no 36".
 *
 * @example
 * ```ts
 * const spawn = unluredSpawn(d);
 * if (spawn !== undefined && d.time >= spawn - 2.4) {
 *   yield* lureLateSpawn(d, tile(24, 32));
 * }
 * ```
 */
export function unluredSpawn(p: PlayerApi): number | undefined {
  const { healersOut, healersTotal } = p.game;
  if (healersOut === healersTotal || heardChat(p, "no 36")) {
    return undefined;
  }
  const next =
    (Math.floor(p.time / SPAWN_INTERVAL_SECONDS + TICK / SPAWN_INTERVAL_SECONDS / 2) + 1) * SPAWN_INTERVAL_SECONDS;
  if (heardChat(p, "no 42")) {
    return next >= 60 ? next : undefined;
  }
  return heardChat(p, "54sp", { role: "healer" }) ? next : undefined;
}

/**
 * Stands in the spawn's sight on the tile until the late reserve of {@link unluredSpawn} picks a target.
 *
 * @example
 * ```ts
 * yield* lureLateSpawn(d, tile(24, 32));
 * ```
 */
export function* lureLateSpawn(p: PlayerApi, at: Tile): ScriptSteps {
  const spawn = unluredSpawn(p);
  if (spawn === undefined) {
    return;
  }
  yield* p.send(p.clicks.walk(at));
  const picked = () => p.game.healersOut === p.game.healersTotal && p.game.healer(p.game.healersTotal)?.target != null;
  yield* p.waitUntil(() => picked() || p.time >= spawn + PICK_TICKS * TICK - TICK / 2);
}
