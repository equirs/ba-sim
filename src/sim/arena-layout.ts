import { tile, type Tile } from "./tile";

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
export const RUNNER_SPAWN = tile(36, 47);
/** The row of the runner exit cave. A runner standing on it at the start or middle of its cycle escapes. */
export const ESCAPE_ROW = 14;

/** Tiles penance can't enter though players can. From BaSim; not yet seen in game logs. */
export const PENANCE_BLOCKED: readonly Tile[] = [
  tile(20, 30),
  tile(21, 30),
  tile(22, 30),
  tile(39, 30),
  tile(40, 30),
  tile(41, 30),
  tile(46, 17),
  tile(46, 18),
  tile(46, 19),
  tile(46, 20),
  tile(27, 32),
];

/** From BaSim; not yet seen in game logs. */
export const HEALER_SPAWN = tile(42, 45);
