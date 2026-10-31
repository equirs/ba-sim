import type { PlayerApi } from "../sim/scripting/player-api";
import type { ScriptSteps } from "../sim/scripting/script";

/** Waits until a healer spawns, and notes if it can see the defender then. */
export function* hideFromHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/** Waits until a healer spawns, and notes if it can't see the defender then, e.g. to lure it to a cannon. */
export function* lureHealerSpawn(d: PlayerApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!d.game.healerSpawnCanSee(d.me.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}
