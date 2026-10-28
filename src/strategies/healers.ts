import { HEALER_SPAWN } from "../sim/arena-layout";
import { npcCanSee } from "../sim/map/line-of-sight";
import type { DefenderApi } from "../sim/scripting/defender-api";
import type { ScriptSteps } from "../sim/scripting/script";

/** Waits until a healer spawns, and notes if it can see the defender then. */
export function* hideFromHealerSpawn(d: DefenderApi, spawnTime: number): ScriptSteps {
  yield* d.waitUntilTime(spawnTime);
  if (npcCanSee(d.game.map, HEALER_SPAWN, d.player.position)) {
    d.note(`seen by the healer at ${spawnTime.toFixed(1)}`);
  }
}
