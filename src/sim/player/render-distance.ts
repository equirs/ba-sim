import { chebyshev, type Tile } from "../tile";

/** How far apart a player and another player or NPC can be for the player's client to draw it, as the server sends them. */
export const RENDER_DISTANCE = 15;

/** Returns whether the client of a player standing on `viewer` draws an actor on the tile. */
export function inRenderDistance(viewer: Tile, at: Tile): boolean {
  return chebyshev(viewer, at) <= RENDER_DISTANCE;
}
