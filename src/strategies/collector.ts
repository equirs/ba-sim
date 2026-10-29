import type { Teammate } from "../sim/scripting/scripted-game";
import { tile, type Tile } from "../sim/tile";
import { WEST_OF_RUNNER_SPAWN } from "./tiles";

// a dead end north of where west runners stop, out of every runner's way
const WAITING_TILE = tile(30, 48);

/** Returns a stand-in collector who waits on the tile, by default near the runner spawn, keeping runners rendered. */
export function collectorWaiting(at: Tile = WAITING_TILE): Teammate {
  return { start: at, role: "collector", script: function* () {} };
}

/**
 * Returns a stand-in collector who waits near the runner spawn, then moves onto the blocking tile once runner n
 * spawns, so only that runner's west movement is blocked.
 */
export function collectorBlocking(n: number, at: Tile = WEST_OF_RUNNER_SPAWN): Teammate {
  return {
    start: WAITING_TILE,
    role: "collector",
    script: function* (c) {
      yield* c.waitUntil(() => c.runner(n) !== undefined);
      yield* c.walkTo(at);
      c.note("collector blocking");
    },
  };
}
