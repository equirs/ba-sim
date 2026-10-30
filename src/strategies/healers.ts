import { npcCanSee } from "../sim/map/line-of-sight";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { ScriptSteps } from "../sim/scripting/script";

/** Waits until a healer spawns, and notes if it can see the defender then. */
export function* hideFromHealerSpawn(d: DefenderApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (npcCanSee(d.game.map, d.game.layout.healerSpawn, d.player.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}

/** Waits until a healer spawns, and notes if it can't see the defender then, e.g. to lure it to a cannon. */
export function* lureHealerSpawn(d: DefenderApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (!npcCanSee(d.game.map, d.game.layout.healerSpawn, d.player.position)) {
    d.note(`unseen by the healer at ${spawnTime.toFixed(1)}`);
  }
}
