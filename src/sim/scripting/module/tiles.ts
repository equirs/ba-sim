import { EAST_TRAP, RUNNER_SPAWN } from "./arena";
import { tile } from "./tile";

// tiles strats use on waves 1-9, many of them named in the comprehensive defender guide

/** The trap food tile north of the east trap. */
export const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
/** The trap food tile north-west of the east trap. */
export const NORTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
export const NEXT_TO_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y);
export const SOUTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y - 1);
/** Where the defender waits out of the way, two tiles east of the trap. */
export const EAST_OF_TRAP = tile(EAST_TRAP.x + 2, EAST_TRAP.y);
/** One tile north-west of where a runner stops after one south movement. */
export const SHIR_MAINSTACK = tile(35, 43);
/** Half-way from the trap food to the mainstack, on the running path between them. */
export const TRAIL = tile(39, 39);
export const HENKE_MAINSTACK = tile(36, 42);
/** A tile the defender runs over on the way from the trap food to the Henke mainstack. */
export const HENKE_TRAIL = tile(38, 40);
/** One tile west of the runner spawn, where standing stops a new runner's west movement. */
export const WEST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x - 1, RUNNER_SPAWN.y);
/** The last tile of a west movement, where a teammate blocks a runner so it stops a tile short. */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
/** By the fighter spawn cave, where attackers wait out of the runners' way. */
export const FIGHTER_CAVE = tile(24, 46);
/** By the west cannon, where wave 10 strats lure a healer. */
export const WEST_CANNON = tile(21, 33);
