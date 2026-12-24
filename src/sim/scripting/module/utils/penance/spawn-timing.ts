import type { PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK } from "../../core/time";

// a first food landing this long after a spawn keeps the spawn's poison timing
const FRESH_SPAWN_WINDOW = 2.4;

/**
 * Returns the last click that lands a first food in a spawn's window, e.g. 19.8 for the 18s.
 *
 * @category Healer spawns
 */
export function lastFreshSpawnClick(spawnTime: number): number {
  return spawnTime + FRESH_SPAWN_WINDOW - TICK;
}

/**
 * Returns the last time a player can click something else and still land a first food on a healer in its window. It
 * leaves a spare tick, since a click on the tick a pending food lands is lost and a click right after a step waits.
 * `from` is where the player leaves from, e.g. beside a healer it is feeding.
 *
 * @category Healer spawns
 */
export function leaveForFreshSpawn(h: PlayerApi, healerId: number, spawnTime: number, from = h.me.position): number {
  const at = h.game.healer(healerId)?.position ?? h.game.healerSpawn;
  const runTicks = Math.ceil(Math.max(chebyshev(from, at) - 1, 0) / 2);
  return lastFreshSpawnClick(spawnTime) - (runTicks + 1) * TICK;
}

/**
 * Returns a time that only moves earlier. A healer walking up to the player would otherwise keep pushing a leave time
 * back until the player is chasing something else.
 *
 * @category Healer spawns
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
 *
 * @category Healer spawns
 */
export function* hideFromHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Returns whether a player in the healer spawn's sight, or headed into it, has to leave for the tile now to be out of it
 * by the spawn time, running there.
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
 * Walks to the tile, unless already headed there, and waits for the healer spawn.
 *
 * @category Healer spawns
 */
export function* hideForSpawn(p: PlayerApi, spawnTime: number, spot: Tile): ScriptSteps {
  if (!sameTile(p.me.destination ?? p.me.position, spot)) {
    yield* p.send(p.clicks.walk(spot));
  }
  yield* p.waitUntilTime(spawnTime);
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
 *
 * @category Healer spawns
 */
export function* lureHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/**
 * Returns whether every healer of the wave has spawned, the 8th too.
 *
 * @category Spawns and deaths
 */
export function lastHealerOut(p: PlayerApi): boolean {
  return p.game.healersOut >= p.game.healersTotal;
}
