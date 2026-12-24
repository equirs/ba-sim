import { EAST_CANNON, HORN_OF_GLORY, WEST_CANNON } from "./map/platforms";
import { SHARED_SCENERY, WAVE_TEN_SCENERY, type Scenery } from "./map/scenery";
import { EAST_TRAP, WEST_LOGS, EAST_LOGS, RUNNER_SPAWN } from "./scripting/module/tiles";
import * as w10 from "./scripting/module/tiles/w10";
import { area, inArea, tile, type Area, type Tile } from "./tile";

export {
  COLLECTOR_CONVERTER,
  EAST_TRAP,
  FIGHTER_SPAWN,
  HAMMER_SPAWN,
  RANGER_SPAWN,
  WEST_TRAP,
} from "./scripting/module/tiles";

// in game coordinates, the same in every wave unless the layout below says otherwise

/** The tile players stand on to use the defender dispenser, which is the object south of it. */
export const DEFENDER_DISPENSER = tile(34, 15);
export const DEFENDER_DISPENSER_OBJECT = tile(34, 14);
/** The tile players stand on to use the healer dispenser, which is the object south of it. */
export const HEALER_DISPENSER = tile(35, 15);
/** The tile players stand on to use the attacker dispenser, which is the object south of it. */
export const ATTACKER_DISPENSER = tile(33, 15);
export const ATTACKER_DISPENSER_OBJECT = tile(33, 14);
export const HEALER_DISPENSER_OBJECT = tile(35, 14);
/** The start room's ladder, from the scene dumps of both layouts. */
export const LADDER = tile(21, 16);
/** The row of the runner exit cave. A runner standing on it at the start or middle of its cycle escapes. */
export const ESCAPE_ROW = 14;

/** The tiles that differ between the arena of waves 1-9 and wave 10's. */
export interface ArenaLayout {
  /** Where each scroll slot spawns, from the scroller in slot 1. */
  readonly startSlots: readonly [Tile, Tile, Tile, Tile, Tile];
  readonly logSpawns: readonly [Tile, Tile];
  readonly runnerSpawn: Tile;
  readonly healerSpawn: Tile;
  /** The row a runner walks to after eating bad food. */
  readonly blughRow: number;
  /** The farthest east a runner's free movement goes. */
  readonly eastLimit: number;
  /** Tiles penance can't enter though players can. */
  readonly penanceBlocked: readonly Area[];
  /** The tiles of the egg launcher NPCs, which stand on the launcher objects. */
  readonly eggLaunchers: readonly Tile[];
  /** The tiles of the egg hoppers, a tile east of each launcher. */
  readonly eggHoppers: readonly Tile[];
  readonly scenery: readonly Scenery[];
}

export const WAVES_ONE_TO_NINE: ArenaLayout = {
  startSlots: [tile(31, 18), tile(30, 17), tile(32, 17), tile(29, 16), tile(33, 16)],
  logSpawns: [WEST_LOGS, EAST_LOGS],
  runnerSpawn: RUNNER_SPAWN,
  healerSpawn: tile(42, 45),
  blughRow: EAST_TRAP.y + 4,
  eastLimit: EAST_TRAP.x,
  // (27, 32) is an open floor tile, confirmed in game
  penanceBlocked: [...WEST_CANNON, ...EAST_CANNON, ...HORN_OF_GLORY, area(27, 32, 27, 32)],
  eggLaunchers: [tile(21, 34), tile(40, 34)],
  eggHoppers: [tile(22, 34), tile(41, 34)],
  scenery: SHARED_SCENERY,
};

export const WAVE_TEN: ArenaLayout = {
  // slots 1-3 are a tile west of waves 1-9's, and slots 4 and 5 swap sides
  startSlots: [tile(30, 18), tile(29, 17), tile(31, 17), tile(32, 16), tile(28, 16)],
  logSpawns: [w10.WEST_LOGS, w10.EAST_LOGS],
  runnerSpawn: w10.RUNNER_SPAWN,
  healerSpawn: w10.HEALER_SPAWN,
  blughRow: EAST_TRAP.y - 4,
  // unconfirmed in game
  eastLimit: EAST_TRAP.x - 1,
  penanceBlocked: [...WEST_CANNON, ...HORN_OF_GLORY],
  eggLaunchers: [tile(21, 34)],
  eggHoppers: [tile(22, 34)],
  scenery: [...SHARED_SCENERY, ...WAVE_TEN_SCENERY],
};

export function arenaLayout(wave: number): ArenaLayout {
  return wave === 10 ? WAVE_TEN : WAVES_ONE_TO_NINE;
}

export function blocksPenance(layout: ArenaLayout, t: Tile): boolean {
  return layout.penanceBlocked.some((a) => inArea(a, t));
}
