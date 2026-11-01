import type { PlayerApi, ScriptSteps } from "./api";

/** Waits until a healer spawns, and notes if it can see the player then. */
export function* hideFromHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/** Waits until a healer spawns, and notes if it can't see the player then, e.g. to lure it to a cannon. */
export function* lureHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}
