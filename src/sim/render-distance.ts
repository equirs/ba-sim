import { chebyshev, type Tile } from "./tile";

// how far from the player the client draws other actors, as the server sends them
const RENDER_DISTANCE = 15;

/** Returns whether the client of a player standing on `viewer` draws an actor on the tile. */
export function inRenderDistance(viewer: Tile, at: Tile): boolean {
  return chebyshev(viewer, at) <= RENDER_DISTANCE;
}
