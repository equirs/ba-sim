/**
 * Named tiles: landmarks of the arena, then tiles the built-in strats use.
 *
 * @module ba-sim/tiles
 */

import { tile } from "./core/tile";

// in game coordinates from the plugin logs

export const EAST_TRAP = tile(45, 34);
export const WEST_TRAP = tile(15, 33);
export const HAMMER_SPAWN = tile(32, 42);
/** Where runners spawn on waves 1-9. */
export const RUNNER_SPAWN = tile(36, 47);
/** The egg launchers on waves 1-9. Wave 10 only has the west one. */
export const WEST_LAUNCHER = tile(21, 34);
export const EAST_LAUNCHER = tile(40, 34);
/** The egg hoppers, a tile east of each launcher. */
export const WEST_HOPPER = tile(22, 34);
export const EAST_HOPPER = tile(41, 34);
/** Where healers spawn on waves 1-9. */
export const HEALER_SPAWN = tile(42, 45);
/** Where the west and east logs spawn on waves 1-9. */
export const COLLECTOR_CONVERTER = tile(36, 14);
/** The tile a healer stands on to use the healer item machine. */
export const HEALER_DISPENSER = tile(35, 15);
/** Where fighters and rangers spawn (75 of 76 and 36 of 43 logged spawns). */
export const FIGHTER_SPAWN = tile(24, 47);
export const RANGER_SPAWN = tile(18, 45);
export const WEST_LOGS = tile(28, 47);
export const EAST_LOGS = tile(29, 46);

// tiles strats use on waves 1-9, many of them named in the comprehensive defender guide

/** The trap food tile north of the east trap. */
export const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
/** Where a defender drops food that draws runners crashed on the trap food off it (user). */
export const DISTRACTION_FOOD = tile(42, 38);
/** The trap food tile north-west of the east trap. */
export const NORTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
/** The wave 10 trap food tile for leftover runners, west of the east trap (user). */
export const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
/** The food tile north-east of the east trap, where W5 Yolo stacks the runners. */
export const NORTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
export const NEXT_TO_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y);
export const SOUTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y - 1);
/** Where a defender drops food for a late runner and holds it there for a multikill, e.g. on W3 eggless. */
export const SOUTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y - 1);
/** Where the defender waits out of the way, two tiles east of the trap. */
export const EAST_OF_TRAP = tile(EAST_TRAP.x + 2, EAST_TRAP.y);
/** One tile north-west of where a runner stops after one south movement. */
export const SHIR_MAINSTACK = tile(35, 43);
/** Half-way from the trap food to the mainstack, on the running path between them. */
export const TRAIL = tile(39, 39);
export const HENKE_MAINSTACK = tile(36, 42);
/** A tile the defender runs over on the way from the trap food to the Henke mainstack. */
export const HENKE_TRAIL = tile(38, 40);
/** West of the hammer spawn, where a single food draws a first runner that went west twice back to the mainstack. */
export const WEST_OF_HAMMER = tile(HAMMER_SPAWN.x - 1, HAMMER_SPAWN.y);
/** 4 east of the Shir mainstack, used to keep the 18s healer farther east, can also bump east runners */
export const DELAY_POST_MAINSTACK = tile(39, 43);
/** One tile west of the runner spawn, where standing stops a new runner's west movement. */
export const WEST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x - 1, RUNNER_SPAWN.y);
/** The last tile of a west movement, where a teammate blocks a runner so it stops a tile short. */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
/** On the west cannon ramp. Attackers and collector start moving this way to avoid luring healers at wave start */
export const RUN_UP_WEST_START = tile(21, 31);
/**
 * Where the healer player heads for the 6s after the first stock, never reached since the 6s's click comes on the way.
 * (46,38) works as well, and (46,37) only where the defender lures the 6s (user).
 */
export const SIX_WAIT = tile(46, 36);
/** South-east of the healer spawn on the x = 45 lane, where the healer player meets fresh healers, e.g. the 12s (user). */
export const SPAWN_MEET = tile(45, 41);
/** Beside the ranger spawn, far west and out of the healers' sight, where the collector takes the first call's eggs. */
export const WEST_EGG_WAIT = tile(18, 46);
/** By the fighter spawn cave, where attackers wait out of the runners' way. */
export const FIGHTER_CAVE = tile(24, 46);
/** The south end of the run up the arena at x 24 to 26, which the healer spawn can't see. Nothing south of it is seen either. */
export const HIDDEN_RUN = tile(26, 29);
/** North of the east cannon, from where the way down to the hopper stays out of the healer spawn's sight. */
export const EAST_CANNON_APPROACH = tile(37, 29);
/** Beside the collector converter, from the north. */
export const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
/** By the west cannon, where wave 10 strats lure a healer. */
export const WEST_CANNON = tile(21, 33);
