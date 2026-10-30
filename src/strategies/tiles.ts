import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../sim/arena-layout";
import { tile } from "../sim/tile";

const RUNNER_SPAWN = WAVES_ONE_TO_NINE.runnerSpawn;

// tiles the comprehensive defender guide names, for waves 1-9

/** The trap food tile north of the east trap. */
export const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
/** One tile north-west of where a runner stops after one south movement. */
export const SHIR_MAINSTACK = tile(35, 43);
/** Half-way from the trap food to the mainstack, on the running path between them. */
export const TRAIL = tile(39, 39);
/** Where the defender waits out of the way, two tiles east of the trap. */
export const EAST_OF_TRAP = tile(EAST_TRAP.x + 2, EAST_TRAP.y);
/** One tile west of the runner spawn, where standing stops a new runner's west movement. */
export const WEST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x - 1, RUNNER_SPAWN.y);
