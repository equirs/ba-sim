import { RENDER_DISTANCE } from "../scripting/module/mechanics";
import { chebyshev, type Tile } from "../tile";

export { RENDER_DISTANCE };

/** Returns whether the client of a player standing on `viewer` draws an actor on the tile. */
export function inRenderDistance(viewer: Tile, at: Tile): boolean {
  return chebyshev(viewer, at) <= RENDER_DISTANCE;
}
