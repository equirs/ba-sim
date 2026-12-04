import { Group, type Object3D } from "three";
import type { CollisionMap } from "../../../sim/map/collision-map";
import { buildArena } from "./arena";
import { OWN_OBJECT_IDS } from "./arena-objects";
import { buildChunkLines } from "./chunk-lines";
import type { ObjectSizes, SceneDump } from "../models/client-dump";
import { buildClientScene } from "../client-scene";
import type { Clickable } from "../clickbox";
import { Terrain } from "./terrain";
import type { TileOrder } from "./tile-order";

/** The arena the 3D view shows for a region. */
export interface ShownArena {
  readonly region: number;
  readonly terrain: Terrain;
  readonly floors: Object3D;
  readonly objects: Object3D;
  /** The objects' faces the client blends with what's behind them, which hide nothing. */
  readonly translucent: Object3D;
  readonly chunkLines: Object3D;
  /** The client's draw order for its own scene. A stand-in arena draws its floor first. */
  readonly order: TileOrder | null;
  /** The scenery an item can be used on, built when first needed. */
  scenery: readonly Clickable[] | null;
}

/** The scene data a region's arena is built from. */
export interface ArenaAssets {
  readonly terrains: ReadonlyMap<number, Terrain>;
  readonly scenes: ReadonlyMap<number, SceneDump>;
  readonly objectSizes: ObjectSizes;
}

/**
 * Builds the client's own scene for the region when there is a dump of it, or a stand-in from the collision map. The
 * stand-in is flat, so it ignores the terrain.
 */
export function buildShownArena(map: CollisionMap, region: number, assets: ArenaAssets): ShownArena {
  const dump = assets.scenes.get(region);
  const terrain = dump === undefined ? Terrain.FLAT : (assets.terrains.get(region) ?? Terrain.FLAT);
  const chunkLines = buildChunkLines(map, terrain);
  // after the whole arena
  chunkLines.renderOrder = Number.MAX_SAFE_INTEGER;
  if (dump === undefined) {
    const { ground, objects } = buildArena(map);
    return {
      region,
      terrain,
      floors: ground,
      objects,
      translucent: new Group(),
      chunkLines,
      order: null,
      scenery: null,
    };
  }
  const scene = buildClientScene(dump, terrain, OWN_OBJECT_IDS, assets.objectSizes);
  return { region, terrain, ...scene, chunkLines, scenery: null };
}

/** Returns every part of the arena the scene holds. */
export function arenaParts({ floors, objects, translucent, chunkLines }: ShownArena): Object3D[] {
  return [floors, objects, translucent, chunkLines];
}
