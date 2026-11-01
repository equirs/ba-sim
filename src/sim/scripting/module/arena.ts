import { tile } from "./tile";

// in game coordinates from the plugin logs

export const EAST_TRAP = tile(45, 34);
export const WEST_TRAP = tile(15, 33);
export const HAMMER_SPAWN = tile(32, 42);
/** Where runners spawn on waves 1-9. */
export const RUNNER_SPAWN = tile(36, 47);
/** Where the west and east logs spawn on waves 1-9. */
export const LOG_SPAWNS = [tile(28, 47), tile(29, 46)] as const;
