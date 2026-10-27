import { tile } from "./tile";

// waves 1-9, in game coordinates from the plugin logs

/** The defender's spawn when the scroll lists them last. */
export const DEFENDER_START = tile(33, 16);
/** The tile players stand on to use the defender dispenser, which is the object south of it. */
export const DEFENDER_DISPENSER = tile(34, 15);
export const DEFENDER_DISPENSER_OBJECT = tile(34, 14);
export const EAST_TRAP = tile(45, 34);
export const WEST_TRAP = tile(15, 33);
export const LOG_SPAWNS = [tile(28, 47), tile(29, 46)] as const;
export const HAMMER_SPAWN = tile(32, 42);
