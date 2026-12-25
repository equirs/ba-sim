import { Group, LineSegments, Mesh, type Object3D } from "three";
import type { CollisionMap } from "../../../sim/map/collision-map";
import { buildArena } from "./arena";
import { OWN_OBJECT_IDS } from "./arena-objects";
import { buildChunkLines } from "./chunk-lines";
import type { ObjectDump, ObjectSizes, SceneDump } from "../models/client-dump";
import { buildClientScene } from "../client-scene";
import type { Clickable } from "../clickbox";
import { Terrain } from "./terrain";
import type { TileOrder } from "./tile-order";

/** The arena the 3D view shows for a region. */
export interface ShownArena {
  readonly region: number;
  /** The ground decorations it was built with. */
  readonly decorations: readonly ObjectDump[];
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
 * stand-in is flat, so it ignores the terrain and decorations.
 */
export function buildShownArena(
  map: CollisionMap,
  region: number,
  assets: ArenaAssets,
  decorations: readonly ObjectDump[],
): ShownArena {
  const dump = assets.scenes.get(region);
  const terrain = dump === undefined ? Terrain.FLAT : (assets.terrains.get(region) ?? Terrain.FLAT);
  const chunkLines = buildChunkLines(map, terrain);
  // after the whole arena
  chunkLines.renderOrder = Number.MAX_SAFE_INTEGER;
  if (dump === undefined) {
    const { ground, objects } = buildArena(map);
    return {
      region,
      decorations,
      terrain,
      floors: ground,
      objects,
      translucent: new Group(),
      chunkLines,
      order: null,
      scenery: null,
    };
  }
  const detailed = { ...dump, objects: [...dump.objects, ...decorations] };
  const scene = buildClientScene(detailed, terrain, OWN_OBJECT_IDS, assets.objectSizes);
  return { region, decorations, terrain, ...scene, chunkLines, scenery: null };
}

/** Returns every part of the arena the scene holds. */
export function arenaParts({ floors, objects, translucent, chunkLines }: ShownArena): Object3D[] {
  return [floors, objects, translucent, chunkLines];
}

/** Frees the arena's geometry on the graphics card. */
export function disposeArena(arena: ShownArena): void {
  for (const part of arenaParts(arena)) {
    part.traverse((object) => {
      if (object instanceof Mesh || object instanceof LineSegments) {
        object.geometry.dispose();
      }
    });
  }
}
