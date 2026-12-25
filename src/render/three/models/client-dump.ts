import { fetchClientJson } from "../../../assets/client-files";
import { BRIGHTNESS } from "../../osrs/jagex-color";
// a scene export in fine units (128 per tile) of the arena region

export interface SceneDump {
  readonly region: number;
  readonly camera: { readonly brightness: number };
  readonly tiles: readonly TileDump[];
  /** Floors on the planes above, which the client draws on the ground level, e.g. along the arena's walls. */
  readonly upperTiles?: readonly UpperTileDump[];
  readonly objects: readonly ObjectDump[];
}

export interface UpperTileDump extends FloorDump {
  readonly x: number;
  readonly y: number;
  readonly plane: number;
  readonly heights: readonly [number, number, number, number];
}

export interface TileDump extends FloorDump {
  readonly x: number;
  readonly y: number;
  /** Corner heights in the dumped plane, south-west first and counterclockwise. A bridge stands on another plane. */
  readonly heights: readonly [number, number, number, number];
  /** The floor under a bridge, e.g. a cannon platform. */
  readonly below?: FloorDump;
}

export interface FloorDump {
  /** A flat floor's lit colors at the south-west, south-east, north-east and north-west corners. */
  readonly paint?: { readonly colors: readonly [number, number, number, number]; readonly texture: number };
  /** The triangles of a floor with shaped overlays, e.g. a path's diagonal edge. */
  readonly shape?: ShapeDump;
}

export interface ShapeDump {
  readonly vertexX: readonly number[];
  readonly vertexY: readonly number[];
  readonly vertexZ: readonly number[];
  readonly faces: readonly [readonly number[], readonly number[], readonly number[]];
  readonly colors: readonly [readonly number[], readonly number[], readonly number[]];
}

export interface ObjectDump {
  readonly kind: "game" | "wall" | "decoration" | "ground";
  readonly id: number;
  /** Quarter turns from the object's own facing. */
  readonly rotation: number;
  readonly x: number;
  readonly y: number;
  /** The height the model stands at, where lower is higher up. */
  readonly z: number;
  /** Turn about the vertical axis, 2048 to a full turn. */
  readonly orientation: number;
  /** Missing when the client kept no model for the object. */
  readonly model?: ModelDump;
  /** Whether it stands under a bridge, e.g. the side of a cannon platform. */
  readonly below?: boolean;
  /** The plane above the dumped one it stands on, if it does. */
  readonly plane?: number;
}

export interface ModelDump {
  readonly vertexX: readonly number[];
  readonly vertexY: readonly number[];
  readonly vertexZ: readonly number[];
  readonly faces: readonly [readonly number[], readonly number[], readonly number[]];
  /** Each face's lit color at its three corners. A third color of -1 means flat, and -2 hidden. */
  readonly colors: readonly [readonly number[], readonly number[], readonly number[]];
  /** Signed bytes, as Java writes them: 0 is opaque and -1 (255) invisible. */
  readonly transparencies?: readonly number[];
}

/** Each object's size in tiles before rotation, for objects bigger than a tile. */
export type ObjectSizes = ReadonlyMap<number, readonly [number, number]>;

/** Loads the object sizes exported from the game cache. */
export async function loadObjectSizes(): Promise<ObjectSizes> {
  return byId(await fetchClientJson<Record<string, readonly [number, number]>>("cache-models/object-sizes.json"));
}

/** The name of each object the client lists in its menus. */
export type ObjectNames = ReadonlyMap<number, string>;

/** Loads the object names exported from the game cache. */
export async function loadObjectNames(): Promise<ObjectNames> {
  return byId(await fetchClientJson<Record<string, string>>("cache-models/object-names.json"));
}

function byId<T>(exported: Record<string, T> | null): Map<number, T> {
  return new Map(Object.entries(exported ?? {}).map(([id, value]) => [Number(id), value]));
}

/** Returns the brightness setting the dumps were taken at, or the client's high setting without any. */
export function dumpBrightness(dumps: ReadonlyMap<number, SceneDump>): number {
  return [...dumps.values()][0]?.camera.brightness ?? BRIGHTNESS.high;
}

/** Loads the region's ground decorations that the client leaves out in low detail, or null without an export of them. */
export function loadGroundDetail(region: number): Promise<readonly ObjectDump[] | null> {
  return fetchClientJson<readonly ObjectDump[]>(`client-dumps/ground-detail-${region}.json`);
}

/** Loads the client's dump of each region's scene. The view falls back to its stand-in arena without one. */
export async function loadSceneDumps(regions: readonly number[]): Promise<Map<number, SceneDump>> {
  const dumps = new Map<number, SceneDump>();
  await Promise.all(
    regions.map(async (region) => {
      const dump = await fetchClientJson<SceneDump>(`client-dumps/scene-${region}.json`);
      if (dump !== null) {
        dumps.set(region, dump);
      }
    }),
  );
  return dumps;
}
