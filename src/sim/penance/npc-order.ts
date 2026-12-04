import type { Healer } from "./healers/healer";
import type { Runner } from "./runners/runner";

/** Returns the runners and healers in the order they act, which logs show follows spawn order. */
export function npcsBySpawn(runners: readonly Runner[], healers: readonly Healer[]): (Runner | Healer)[] {
  const npcs: (Runner | Healer)[] = [];
  let next = 0;
  for (const runner of runners) {
    while (next < healers.length && healers[next]!.spawnedOn < runner.spawnedOn) {
      npcs.push(healers[next++]!);
    }
    npcs.push(runner);
  }
  npcs.push(...healers.slice(next));
  return npcs;
}
