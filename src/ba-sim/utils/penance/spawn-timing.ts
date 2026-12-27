import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK } from "../../core/time";

// how long after a healer's spawn its first food can land and still keep the spawn's poison timing
const FRESH_SPAWN_WINDOW = 2.4;

/**
 * Returns the last click that lands a healer's first food within its fresh spawn window, e.g. 19.8 for the 18s.
 *
 * @category Healer spawns
 */
export function lastFreshSpawnClick(spawnTime: number): number {
  return spawnTime + FRESH_SPAWN_WINDOW - TICK;
}

/**
 * Returns the last time a player can click something else and still land a healer's first food within its window.
 * `from` is where the player leaves from, e.g. beside a healer they're feeding. This includes a spare tick, since a
 * click is lost on the tick a pending food lands, and a click right after a step has to wait.
 *
 * @category Healer spawns
 */
export function leaveForFreshSpawn(h: PlayerApi, healerId: number, spawnTime: number, from = h.me.position): number {
  const at = h.game.healer(healerId)?.position ?? h.game.healerSpawn;
  const runTicks = Math.ceil(Math.max(chebyshev(from, at) - 1, 0) / 2);
  return lastFreshSpawnClick(spawnTime) - (runTicks + 1) * TICK;
}

/**
 * Returns a version of `time` that never gets later. Without it, a healer walking toward the player keeps pushing back
 * the time to leave, until the player is chasing something else.
 *
 * @category Healer spawns
 */
export function soonest(time: () => number): () => number {
  let earliest = Infinity;
  return () => (earliest = Math.min(earliest, time()));
}

/**
 * Waits for a healer's spawn time, then adds a note if the healer can see the player. It doesn't move the player.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(45, 37));
 * yield* checkHiddenAtSpawn(d, 12.0);
 * ```
 *
 * @category Healer spawns
 */
export function* checkHiddenAtSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Returns whether the player has to run to the tile now to be out of the healer spawn's sight by the spawn time. Only
 * true if the player is in its sight or heading into it.
 *
 * @example
 * ```ts
 * if (spawnHideDue(d, 42.0, tile(42, 31))) {
 *   yield* hideForSpawn(d, 42.0, tile(42, 31));
 * }
 * ```
 *
 * @category Healer spawns
 */
export function spawnHideDue(p: PlayerApi, spawnTime: number, spot: Tile): boolean {
  const seen = (at: Tile | null) => at !== null && p.game.healerSpawnCanSee(at);
  const ticks = Math.ceil(chebyshev(p.me.position, spot) / 2);
  return (seen(p.me.position) || seen(p.me.destination)) && p.time + TICK * (ticks + 1) >= spawnTime - TICK / 2;
}

/**
 * Walks to the tile, unless the player is already on the way, and waits for the healer to spawn.
 *
 * @category Healer spawns
 */
export function* hideForSpawn(p: PlayerApi, spawnTime: number, spot: Tile): ScriptSteps {
  if (!sameTile(p.me.destination ?? p.me.position, spot)) {
    yield* p.startWalking(spot);
  }
  yield* p.waitUntilTime(spawnTime);
}

/**
 * Waits for a healer's spawn time, then adds a note if the healer can't see the player, e.g. one they want to lure to a
 * cannon. It doesn't move the player.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(30, 32));
 * yield* checkSeenAtSpawn(d, 54.0);
 * yield* d.walkTo(WEST_CANNON);
 * ```
 *
 * @category Healer spawns
 */
export function* checkSeenAtSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Returns whether every healer of the wave has spawned, including the 8th.
 *
 * @category Spawns and deaths
 */
export function lastHealerOut(p: PlayerApi): boolean {
  return p.game.healersOut >= p.game.healersTotal;
}
