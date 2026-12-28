import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { heardChat } from "../../utils/calls/chat-calls";
import { SPAWN_INTERVAL_SECONDS } from "../../mechanics";
import { likelyTarget } from "../../utils/penance/target-guesses";

// W10 X 66s: checks whether reserves are on time for a 66.0 end.

// first reserve, after the first 4 healers
const FIRST_RESERVE = 5;
// 36s, 42s and 48s come out a tick after the 18s, 12s and 6s die
const RESERVES_OUT = [36.6, 42.6, 48.6];

/**
 * Returns whether any of the 36s, 42s or 48s are late. If so, end like X 69s and shoot through main's later stall.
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
 * Returns when the next unlured reserve spawns, either after healer's "54sp" or a 60s after "no 42", since def is busy
 * keeping the 48s by the launcher. After "no 36", main lures every late reserve.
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

// fresh healers pick a target a tick after spawning
const PICK_TICKS = 2;

/**
 * Stand on this tile in healer spawn los until the late reserve ({@link unluredSpawn}) picks a target.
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
  yield* p.startWalking(at);
  const picked = () => {
    const last = p.game.healer(p.game.healersTotal);
    return p.game.healersOut === p.game.healersTotal && last !== undefined && likelyTarget(p, last) !== null;
  };
  yield* p.waitUntil(() => picked() || p.time >= spawn + PICK_TICKS * TICK - TICK / 2);
}
