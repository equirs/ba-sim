import type { PlayerApi, ScriptSteps } from "../core/api";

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
