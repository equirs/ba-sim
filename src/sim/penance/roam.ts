import type { Rng } from "../rng";
import { tile, type Tile } from "../tile";

const ROAM_ODDS = 8;
// confirmed by another player's data. The radius is only known to be above 30
const ROAM_RADIUS = 60;

/**
 * Rolls an idle npc's 1 in 8 chance to roam. Returns a destination in the square around its spawn when it does, else
 * null. The destination can be outside the arena, and the npc keeps walking toward it until it rolls another.
 */
export function rollRoam(rng: Rng, spawn: Tile): Tile | null {
  if (rng.nextInt(ROAM_ODDS) !== 0) {
    return null;
  }
  const offset = () => rng.nextInt(2 * ROAM_RADIUS + 1) - ROAM_RADIUS;
  return tile(spawn.x + offset(), spawn.y + offset());
}
