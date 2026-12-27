/**
 * Named tiles of the wave 10 arena, whose spawns and logs move. The traps, west cannon, dispensers and other landmarks
 * are the same as in `ba-sim/tiles`.
 *
 * @module ba-sim/tiles/w10
 * @category Core
 */

import { tile } from "../core/tile";

/** @category Arena */
export const WEST_LOGS = tile(29, 47);
/**
 * The logs nearer the east trap.
 *
 * @category Arena
 */
export const EAST_LOGS = tile(30, 46);
/** @category Penance spawns */
export const RUNNER_SPAWN = tile(42, 46);
/** @category Penance spawns */
export const HEALER_SPAWN = tile(36, 47);

// tiles strats use

/**
 * Beside the healer spawn's cave, where the healer player blocks the 18s.
 *
 * @category Healer player
 */
export const BESIDE_HEALER_SPAWN = tile(37, 46);
/**
 * Between the healer and runner spawns, where the healer player settles with no healer to feed.
 *
 * @category Healer player
 */
export const BETWEEN_SPAWNS = tile(39, 45);
/**
 * Beside the ranger cave, out of the healer spawn's sight, where the collector takes the first call's eggs.
 *
 * @category Attackers and collector
 */
export const WEST_EGG_WAIT = tile(15, 44);
/**
 * East of the west cannon in the healer spawn's sight, where fresh healers target a teammate who brings them to the
 * cannon.
 *
 * @category Lures and rendering
 */
export const CANNON_LURE = tile(24, 32);
/**
 * The farthest west that still renders a stack on the east trap's food, out of the healer spawn's sight.
 *
 * @category Lures and rendering
 */
export const RENDER_EDGE = tile(31, 31);
