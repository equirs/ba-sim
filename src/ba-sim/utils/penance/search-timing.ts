import type { HealerView } from "../../core/api";

// a healer that sprays a runner searches for a player this many ticks later, then every tick
const PLAYER_SEARCH_DELAY = 3;
// one that sprays a player searches for a runner this many ticks later
const RUNNER_SEARCH_DELAY = 5;

/** Returns what the healer targets next, or already does: a player until it sprays one, then a runner. */
export function searchesFor({ sprayed }: HealerView): "player" | "runner" {
  return sprayed?.kind === "player" ? "runner" : "player";
}

/** Returns the first tick the healer can pick a target since it spawned or last sprayed. */
export function nextSearchOn(healer: HealerView): number {
  if (healer.sprayed === null) {
    return healer.spawnedOn + 1;
  }
  return healer.sprayed.tick + (searchesFor(healer) === "player" ? PLAYER_SEARCH_DELAY : RUNNER_SEARCH_DELAY);
}
