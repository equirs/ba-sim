/**
 * Named tiles of the waves 1-9 arena: landmarks, then tiles the built-in strats use. Wave 10 has the same traps,
 * dispensers and west cannon, and its own spawns and logs are in `ba-sim/tiles/w10`.
 *
 * @module ba-sim/tiles
 * @category Core
 */

import { tile } from "./core/tile";

// in game coordinates

/** @category Arena */
export const EAST_TRAP = tile(45, 34);
/** @category Arena */
export const WEST_TRAP = tile(15, 33);
/** @category Arena */
export const HAMMER_SPAWN = tile(32, 42);
/**
 * Where runners spawn on waves 1-9.
 *
 * @category Penance spawns
 */
export const RUNNER_SPAWN = tile(36, 47);
/**
 * The egg launchers on waves 1-9. Wave 10 only has the west one.
 *
 * @category Arena
 */
export const WEST_LAUNCHER = tile(21, 34);
/** @category Arena */
export const EAST_LAUNCHER = tile(40, 34);
/**
 * The egg hoppers, a tile east of each launcher.
 *
 * @category Arena
 */
export const WEST_HOPPER = tile(22, 34);
/** @category Arena */
export const EAST_HOPPER = tile(41, 34);
/**
 * Where healers spawn on waves 1-9.
 *
 * @category Penance spawns
 */
export const HEALER_SPAWN = tile(42, 45);
/** @category Arena */
export const COLLECTOR_CONVERTER = tile(36, 14);
/**
 * The tile a healer stands on to use the healer item machine.
 *
 * @category Arena
 */
export const HEALER_DISPENSER = tile(35, 15);
/**
 * Where fighters and rangers spawn.
 *
 * @category Penance spawns
 */
export const FIGHTER_SPAWN = tile(24, 47);
/** @category Penance spawns */
export const RANGER_SPAWN = tile(18, 45);
/**
 * Where the west and east logs spawn on waves 1-9.
 *
 * @category Arena
 */
export const WEST_LOGS = tile(28, 47);
/** @category Arena */
export const EAST_LOGS = tile(29, 46);

// tiles strats use on waves 1-9

/**
 * The trap food tile north of the east trap.
 *
 * @category Around the east trap
 */
export const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);
/**
 * Where a defender drops food that draws runners crashed on the trap food off it.
 *
 * @category Around the east trap
 */
export const DISTRACTION_FOOD = tile(42, 38);
/**
 * The trap food tile north-west of the east trap.
 *
 * @category Around the east trap
 */
export const NORTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y + 1);
/**
 * The food tile west of the east trap, e.g. for leftover runners.
 *
 * @category Around the east trap
 */
export const WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);
/**
 * The food tile north-east of the east trap, where W5 Yolo stacks the runners.
 *
 * @category Around the east trap
 */
export const NORTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y + 1);
/** @category Around the east trap */
export const EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y);
/** @category Around the east trap */
export const SOUTH_EAST_OF_TRAP = tile(EAST_TRAP.x + 1, EAST_TRAP.y - 1);
/** @category Around the east trap */
export const SOUTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y - 1);
/**
 * Where a defender drops food for a late runner and holds it there for a multikill, e.g. on W3 eggless.
 *
 * @category Around the east trap
 */
export const SOUTH_WEST_OF_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y - 1);
/**
 * Where the defender waits out of the way.
 *
 * @category Around the east trap
 */
export const TWO_EAST_OF_TRAP = tile(EAST_TRAP.x + 2, EAST_TRAP.y);
/**
 * One tile north-west of where a runner stops after one south movement.
 *
 * @category Mainstacks and trails
 */
export const SHIR_MAINSTACK = tile(35, 43);
/**
 * Half-way from the trap food to the mainstack, on the running path between them.
 *
 * @category Mainstacks and trails
 */
export const TRAIL = tile(39, 39);
/** @category Mainstacks and trails */
export const HENKE_MAINSTACK = tile(36, 42);
/**
 * A tile the defender runs over on the way from the trap food to the Henke mainstack.
 *
 * @category Mainstacks and trails
 */
export const HENKE_TRAIL = tile(38, 40);
/**
 * West of the hammer spawn, where a single food draws a first runner that went west twice back to the mainstack.
 *
 * @category Mainstacks and trails
 */
export const WEST_OF_HAMMER = tile(HAMMER_SPAWN.x - 1, HAMMER_SPAWN.y);
/**
 * 4 east of the Shir mainstack, used to keep the 18s healer farther east, can also bump east runners
 *
 * @category Mainstacks and trails
 */
export const DELAY_POST_MAINSTACK = tile(39, 43);
/**
 * One tile west of the runner spawn, where standing stops a new runner's west movement.
 *
 * @category By the runner spawn
 */
export const WEST_OF_RUNNER_SPAWN = tile(RUNNER_SPAWN.x - 1, RUNNER_SPAWN.y);
/**
 * The last tile of a west movement, where a teammate blocks a runner so it stops a tile short.
 *
 * @category By the runner spawn
 */
export const WEST_MOVEMENT_END = tile(RUNNER_SPAWN.x - 5, RUNNER_SPAWN.y);
/**
 * On the west cannon ramp. Attackers and collector start moving this way to avoid luring healers at wave start
 *
 * @category Attackers and collector
 */
export const RUN_UP_WEST_START = tile(21, 31);
/**
 * Where the healer player heads for the 6s after the first stock, never reached since the 6s's click comes on the way.
 * (46,38) works as well, and (46,37) only where the defender lures the 6s.
 *
 * @category Healer player
 */
export const SIX_WAIT = tile(46, 36);
/**
 * South-east of the healer spawn on the x = 45 lane, where the healer player meets fresh healers, e.g. the 12s.
 *
 * @category Healer player
 */
export const SPAWN_MEET = tile(45, 41);
/**
 * Beside the ranger spawn, far west and out of the healers' sight, where the collector takes the first call's eggs.
 *
 * @category Attackers and collector
 */
export const WEST_EGG_WAIT = tile(18, 46);
/**
 * By the fighter spawn cave, where attackers wait out of the runners' way.
 *
 * @category Attackers and collector
 */
export const FIGHTER_CAVE = tile(24, 46);
/**
 * The south end of the run up the arena at x 24 to 26, out of the healer spawn's sight. Everything south of it is also
 * out of sight.
 *
 * @category Attackers and collector
 */
export const HIDDEN_RUN = tile(26, 29);
/**
 * South-west of the east cannon, from where the way up to the hopper stays out of the healer spawn's sight.
 *
 * @category Attackers and collector
 */
export const EAST_CANNON_APPROACH = tile(37, 29);
/**
 * Beside the collector converter, from the north.
 *
 * @category Attackers and collector
 */
export const AT_CONVERTER = tile(COLLECTOR_CONVERTER.x, COLLECTOR_CONVERTER.y + 1);
/**
 * South of the west launcher, where players shoot from.
 *
 * @category Attackers and collector
 */
export const WEST_CANNON = tile(21, 33);
/**
 * North of the east cannon, on the row where an ss s crash stops the second runner.
 *
 * @category Around the east cannon
 */
export const NORTH_OF_CANNON = tile(38, 36);
/**
 * On the lane along the east cannon's east side.
 *
 * @category Around the east cannon
 */
export const EAST_OF_CANNON = tile(43, 31);
/**
 * The cubby on the east cannon's east side, which renders the healer spawn from out of its sight.
 *
 * @category Around the east cannon
 */
export const CANNON_CUBBY = tile(42, 31);
/**
 * South-east of the healer spawn, where the healer player waits for a fresh healer.
 *
 * @category Healer player
 */
export const AWAIT_SPAWN = tile(43, 43);
/**
 * One click from the 30s as it spawns, so a wrong guess still leaves time for the other food.
 *
 * @category Healer player
 */
export const THIRTY_WAIT = tile(44, 43);
/**
 * South of the east launcher, where players shoot from. Penance can't reach it, so healers lured onto a player
 * there stay by the cannon.
 *
 * @category Attackers and collector
 */
export const EAST_CANNON = tile(40, 33);
/**
 * South-west of the east cannon, out of the healer spawn's sight, where the 2nd attacker waits for late spawns.
 *
 * @category Attackers and collector
 */
export const SAFE_ZONE = tile(36, 31);
/**
 * In a late healer spawn's sight, where the main draws a reserve before its stall.
 *
 * @category Attackers and collector
 */
export const RESERVE_WAIT = tile(43, 30);
/**
 * A step south-west of `RESERVE_WAIT`, out of the healer spawn's sight, where the main stalls once the reserve is out.
 *
 * @category Attackers and collector
 */
export const RESERVE_STALL = tile(42, 29);
/**
 * Beside the ranger spawn, where a claw spec reaches it.
 *
 * @category Attackers and collector
 */
export const BY_THE_RANGER_SPAWN = tile(RANGER_SPAWN.x + 1, RANGER_SPAWN.y);
/**
 * Beside the fighter spawn, out of the healer spawn's sight.
 *
 * @category Attackers and collector
 */
export const BY_THE_FIGHTER_SPAWN = tile(25, 46);
/**
 * By the ranger spawn at the arena's west edge, out of the healers' sight, where the main spends the first call.
 *
 * @category Attackers and collector
 */
export const MAIN_FAR_WEST = tile(16, 44);
/**
 * The 2nd attacker's `MAIN_FAR_WEST`, a tile north so players can tell the attackers apart.
 *
 * @category Attackers and collector
 */
export const SECOND_FAR_WEST = tile(16, 45);
/**
 * South-west of the west cannon, on the collector's way along the west side out of the healers' sight.
 *
 * @category Attackers and collector
 */
export const WEST_SIDE = tile(18, 29);
