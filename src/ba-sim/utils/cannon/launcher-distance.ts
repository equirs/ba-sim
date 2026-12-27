import type { Tile } from "../../core/api";

/**
 * Returns the tile's straight-line distance from the launcher, which picks a shot's target. Chebyshev distance ties
 * tiles the launcher tells apart, e.g. (24, 34) and (23, 31) by the west launcher.
 *
 * @category Aiming
 */
export function launcherDistance(at: Tile, launcher: Tile): number {
  return Math.hypot(at.x - launcher.x, at.y - launcher.y);
}
