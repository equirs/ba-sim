import type { Teammate } from "../sim/scripting/scripted-game";
import { tile, type Tile } from "../sim/tile";

// a dead end north of where west runners stop, out of every runner's way
const WAITING_TILE = tile(30, 48);

/** Returns a stand-in collector who waits on the tile, by default near the runner spawn, keeping runners rendered. */
export function collectorWaiting(at: Tile = WAITING_TILE): Teammate {
  return { start: at, role: "collector", script: function* () {} };
}
