import { EAST_CANNON, HORN_OF_GLORY, WEST_CANNON } from "./map/platforms";
import { area, inArea, tile, type Area, type Tile } from "./tile";

// in game coordinates from the plugin logs, the same in every wave unless the layout below says otherwise

/** The tile players stand on to use the defender dispenser, which is the object south of it. */
export const DEFENDER_DISPENSER = tile(34, 15);
export const DEFENDER_DISPENSER_OBJECT = tile(34, 14);
export const EAST_TRAP = tile(45, 34);
export const WEST_TRAP = tile(15, 33);
export const HAMMER_SPAWN = tile(32, 42);
/** The row of the runner exit cave. A runner standing on it at the start or middle of its cycle escapes. */
export const ESCAPE_ROW = 14;

/** The tiles that differ between the arena of waves 1-9 and wave 10's. */
export interface ArenaLayout {
  /** The defender's spawn when the scroll lists them last. */
  readonly defenderStart: Tile;
  readonly logSpawns: readonly [Tile, Tile];
  readonly runnerSpawn: Tile;
  readonly healerSpawn: Tile;
  /** The row a runner walks to after eating bad food. */
  readonly blughRow: number;
  /** The farthest east a runner's free movement goes. */
  readonly eastLimit: number;
  /** Tiles penance can't enter though players can. */
  readonly penanceBlocked: readonly Area[];
}

export const WAVES_ONE_TO_NINE: ArenaLayout = {
  defenderStart: tile(33, 16),
  logSpawns: [tile(28, 47), tile(29, 46)],
  runnerSpawn: tile(36, 47),
  // from BaSim; not yet seen in game logs
  healerSpawn: tile(42, 45),
  blughRow: EAST_TRAP.y + 4,
  eastLimit: EAST_TRAP.x,
  // (27, 32) is from BaSim; still to check in game that penance can't enter it
  penanceBlocked: [...WEST_CANNON, ...EAST_CANNON, ...HORN_OF_GLORY, area(27, 32, 27, 32)],
};

export const WAVE_TEN: ArenaLayout = {
  // the other start slots sit a tile west of waves 1-9's, but the defender's moves 5 west
  defenderStart: tile(28, 16),
  logSpawns: [tile(29, 47), tile(30, 46)],
  runnerSpawn: tile(42, 46),
  healerSpawn: tile(36, 47),
  blughRow: EAST_TRAP.y - 4,
  // from BaSim; not yet seen in game logs
  eastLimit: EAST_TRAP.x - 1,
  penanceBlocked: [...WEST_CANNON, ...HORN_OF_GLORY],
};

export function arenaLayout(wave: number): ArenaLayout {
  return wave === 10 ? WAVE_TEN : WAVES_ONE_TO_NINE;
}

export function blocksPenance(layout: ArenaLayout, t: Tile): boolean {
  return layout.penanceBlocked.some((a) => inArea(a, t));
}
