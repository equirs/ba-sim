import type { PlayerApi, ScriptSteps } from "../core/api";
import { chebyshev } from "../core/tile";
import { HEALER_SPAWN } from "../tiles";

const TICK = 0.6;
// a first food landing this long after a spawn keeps the spawn's poison timing
const FRESH_SPAWN_WINDOW = 2.4;

/** Returns the last click that lands a first food in a spawn's window, e.g. 19.8 for the 18s. */
export function lastFreshSpawnClick(spawnTime: number): number {
  return spawnTime + FRESH_SPAWN_WINDOW - TICK;
}

/**
 * Returns the last time a player can click something else and still land a first food on a healer in its window. It
 * leaves a spare tick, since a click on the tick a pending food lands is lost and a click right after a step waits.
 */
export function leaveForFreshSpawn(h: PlayerApi, healerId: number, spawnTime: number): number {
  const at = h.game.healers.find((healer) => healer.id === healerId)?.position ?? HEALER_SPAWN;
  const runTicks = Math.ceil(Math.max(chebyshev(h.me.position, at) - 1, 0) / 2);
  return lastFreshSpawnClick(spawnTime) - (runTicks + 1) * TICK;
}

/**
 * Returns a time that only moves earlier. A healer walking up to the player would otherwise keep pushing a leave time
 * back until the player is chasing something else.
 */
export function soonest(time: () => number): () => number {
  let earliest = Infinity;
  return () => (earliest = Math.min(earliest, time()));
}

/**
 * Waits until a healer spawns, and notes if it can see the player then.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(45, 37));
 * yield* hideFromHealerSpawn(d, 12.0);
 * ```
 */
export function* hideFromHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Waits until a healer spawns, and notes if it can't see the player then, e.g. to lure it to a cannon.
 *
 * @example
 * ```ts
 * yield* d.walkTo(tile(30, 32));
 * yield* lureHealerSpawn(d, 54.0);
 * yield* d.walkTo(WEST_CANNON);
 * ```
 */
export function* lureHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}
