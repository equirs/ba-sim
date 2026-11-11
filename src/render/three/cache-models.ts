import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";
import { ClientColors } from "./client-colors";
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
  ladder: "ladder",
  sprayPlayer: "spray-player",
  sprayRunner: "spray-runner",
  lowAlch: "low-alch",
  highAlch: "high-alch",
  greenEggFlight: "green-egg-flight",
  redEggFlight: "red-egg-flight",
  blueEggFlight: "blue-egg-flight",
  greenEggHit: "green-egg-hit",
  redEggHit: "red-egg-hit",
  blueEggHit: "blue-egg-hit",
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
  "sprayPlayer",
  "sprayRunner",
  "lowAlch",
  "highAlch",
  "greenEggFlight",
  "redEggFlight",
  "blueEggFlight",
  "greenEggHit",
  "redEggHit",
  "blueEggHit",
];

export type CacheModelName = keyof typeof MODEL_FILES;
export type CacheModels = Partial<Record<CacheModelName, BufferGeometry>>;
export type CacheAnimations = Partial<Record<CacheModelName, ModelAnimations>>;

interface ExportedModel {
  /** Each vertex's x, y and z in tiles. */
  readonly vertices: number[];
  /** The vertex at each triangle corner. */
  readonly indices: number[];
  /** Packed HSL colors, lit as the client lights the model, one per triangle corner. */
  readonly hsl: number[];
  /** Opacities from 0 to 1, one per triangle corner, on models with translucent faces. */
  readonly alphas?: number[];
}

/**
 * Loads the models and animations dev/cache-export wrote from the local game cache, in colors at the client's brightness
 * setting. Only the dev server has them, since they are Jagex's art; anything missing falls back to stand-in shapes, or
 * a still model.
 */
export async function loadCacheModels(
  brightness: number,
): Promise<{ models: CacheModels; animations: CacheAnimations }> {
  if (!import.meta.env.DEV) {
    return { models: {}, animations: {} };
  }
  const names = Object.keys(MODEL_FILES) as CacheModelName[];
  const exported = await Promise.all(names.map((name) => fetchJson<ExportedModel>(MODEL_FILES[name])));
  const models: CacheModels = {};
  const animations: CacheAnimations = {};
  const palette = new ClientColors(brightness);
  await Promise.all(
    names.map(async (name, i) => {
      const model = exported[i];
      if (model === null || model === undefined) {
        return;
      }
      models[name] = toGeometry(model, palette);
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

function toGeometry({ vertices, indices, hsl, alphas }: ExportedModel, palette: ClientColors): BufferGeometry {
  const positions = indices.flatMap((vertex) => [
    vertices[vertex * 3]!,
    vertices[vertex * 3 + 1]!,
    vertices[vertex * 3 + 2]!,
  ]);
  const colors = hsl.flatMap((corner, i) => {
    const { r, g, b } = palette.color(corner);
    return alphas === undefined ? [r, g, b] : [r, g, b, alphas[i]!];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, alphas === undefined ? 3 : 4));
  return geometry;
}

/**
 * Returns a mesh of a cache model in the colors the client lit it with, so scene lights don't touch it. Tinting the
 * material darkens them, e.g. for a dying runner.
 */
export function modelMesh(geometry: BufferGeometry): Mesh {
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true }));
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
