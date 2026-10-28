// the JSON the ba-achievements debug plugin's SceneLogger writes, in fine units (128 per tile) of the arena region

export interface SceneDump {
  readonly region: number;
  readonly camera: { readonly brightness: number };
  readonly tiles: readonly TileDump[];
  readonly objects: readonly ObjectDump[];
}

export interface TileDump {
  readonly x: number;
  readonly y: number;
  /** South-west, south-east, north-east and north-west corner heights, where lower is higher up. */
  readonly heights: readonly [number, number, number, number];
  /** A flat floor's lit colors, at the same corners as the heights. */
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
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** The height the model stands at, where lower is higher up. */
  readonly z: number;
  /** Turn about the vertical axis, 2048 to a full turn. */
  readonly orientation: number;
  /** Missing when the client kept no model for the object, e.g. one drawn only on the GPU. */
  readonly model?: ModelDump;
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

/** Loads the scene dumps copied into dev/client-dumps, on the dev server only, since they hold Jagex's art. */
export async function loadSceneDumps(regions: readonly number[]): Promise<Map<number, SceneDump>> {
  const dumps = new Map<number, SceneDump>();
  if (!import.meta.env.DEV) {
    return dumps;
  }
  await Promise.all(
    regions.map(async (region) => {
      try {
        const response = await fetch(`dev/client-dumps/scene-${region}.json`);
        if (response.ok) {
          dumps.set(region, (await response.json()) as SceneDump);
        }
      } catch {
        // no dump for this region: the view falls back to its stand-in arena
      }
    }),
  );
  return dumps;
}
