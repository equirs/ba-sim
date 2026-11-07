import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";
import { Animator, toClips, type ExportedAnimations, type ModelAnimations } from "./model-animations";

// the cache export writes one file per model, named as the 3D view uses them
const MODEL_FILES = {
  runner: "runner",
  healer: "healer",
  fighter: "fighter",
  ranger: "ranger",
  brokenTrap: "trap-0",
  damagedTrap: "trap-1",
  trap: "trap-2",
  dispenser: "dispenser",
  healerDispenser: "healer-dispenser",
  redEgg: "red-egg",
  greenEgg: "green-egg",
  blueEgg: "blue-egg",
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
  defenderPlayer: "player-defender",
  attackerPlayer: "player-attacker",
  healerPlayer: "player-healer",
  collectorPlayer: "player-collector",
  imcandoHammer: "imcando-hammer",
  eggLauncher: "egg-launcher",
  emptyHopper: "hopper-0",
  partHopper: "hopper-1",
  fullHopper: "hopper-2",
  sprayPlayer: "spray-player",
  sprayRunner: "spray-runner",
  lowAlch: "low-alch",
  highAlch: "high-alch",
  greenEggFlight: "green-egg-flight",
  redEggFlight: "red-egg-flight",
  greenEggHit: "green-egg-hit",
  redEggHit: "red-egg-hit",
} as const;

// models with animations, which the cache export writes to <file>.anims.json
const ANIMATED: readonly CacheModelName[] = [
  "runner",
  "healer",
  "fighter",
  "ranger",
  "defenderPlayer",
  "attackerPlayer",
  "healerPlayer",
  "collectorPlayer",
  "imcandoHammer",
  "eggLauncher",
  "emptyHopper",
  "partHopper",
  "fullHopper",
  "sprayPlayer",
  "sprayRunner",
  "lowAlch",
  "highAlch",
  "greenEggFlight",
  "redEggFlight",
  "greenEggHit",
  "redEggHit",
];

export type CacheModelName = keyof typeof MODEL_FILES;
export type CacheModels = Partial<Record<CacheModelName, BufferGeometry>>;
export type CacheAnimations = Partial<Record<CacheModelName, ModelAnimations>>;

interface ExportedModel {
  /** Each vertex's x, y and z in tiles. */
  readonly vertices: number[];
  /** The vertex at each triangle corner. */
  readonly indices: number[];
  /** sRGB colors from 0 to 1, one per triangle corner. */
  readonly colors: number[];
  /** Opacities from 0 to 1, one per triangle corner, on models with translucent faces. */
  readonly alphas?: number[];
}

/**
 * Loads the models and animations dev/cache-export wrote from the local game cache. Only the dev server has them,
 * since they are Jagex's art; anything missing falls back to stand-in shapes, or a still model.
 */
export async function loadCacheModels(): Promise<{ models: CacheModels; animations: CacheAnimations }> {
  if (!import.meta.env.DEV) {
    return { models: {}, animations: {} };
  }
  const names = Object.keys(MODEL_FILES) as CacheModelName[];
  const exported = await Promise.all(names.map((name) => fetchJson<ExportedModel>(MODEL_FILES[name])));
  const models: CacheModels = {};
  const animations: CacheAnimations = {};
  await Promise.all(
    names.map(async (name, i) => {
      const model = exported[i];
      if (model === null || model === undefined) {
        return;
      }
      models[name] = toGeometry(model);
      const clips = ANIMATED.includes(name) ? await fetchJson<ExportedAnimations>(`${MODEL_FILES[name]}.anims`) : null;
      if (clips !== null) {
        animations[name] = { indices: model.indices, clips: toClips(clips) };
      }
    }),
  );
  return { models, animations };
}

async function fetchJson<T>(file: string): Promise<T | null> {
  try {
    const response = await fetch(`dev/cache-models/${file}.json`);
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

function toGeometry({ vertices, indices, colors, alphas }: ExportedModel): BufferGeometry {
  const positions = indices.flatMap((vertex) => [
    vertices[vertex * 3]!,
    vertices[vertex * 3 + 1]!,
    vertices[vertex * 3 + 2]!,
  ]);
  const linear = new Color();
  const linearColors = colors.map((value, i) => {
    if (i % 3 === 0) {
      linear.setRGB(colors[i]!, colors[i + 1]!, colors[i + 2]!).convertSRGBToLinear();
    }
    return [linear.r, linear.g, linear.b][i % 3]!;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    "color",
    alphas === undefined
      ? new Float32BufferAttribute(linearColors, 3)
      : new Float32BufferAttribute(
          alphas.flatMap((alpha, i) => [
            linearColors[i * 3]!,
            linearColors[i * 3 + 1]!,
            linearColors[i * 3 + 2]!,
            alpha,
          ]),
          4,
        ),
  );
  // each face has its own vertices, so the normals come out flat
  geometry.computeVertexNormals();
  return geometry;
}

/** Returns a mesh of a cache model, in its own colors. Tinting the material darkens them, e.g. for a dying runner. */
export function modelMesh(geometry: BufferGeometry): Mesh {
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
}

/** A mesh of a cache model, and its animator if the model has animations. */
export interface AnimatedMesh {
  readonly mesh: Mesh;
  readonly animator: Animator | null;
}

/** Returns a mesh of a cache model, with an animator when the model has animations. The animator poses a copy. */
export function animatedMesh(geometry: BufferGeometry, animations: ModelAnimations | undefined): AnimatedMesh {
  if (animations === undefined) {
    return { mesh: modelMesh(geometry), animator: null };
  }
  const mesh = modelMesh(geometry.clone());
  return { mesh, animator: new Animator(mesh, animations) };
}
