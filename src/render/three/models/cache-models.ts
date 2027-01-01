import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import { fetchClientJson } from "../../../assets/client-files";
import { ClientColors } from "./client-colors";
import {
  modelTextures,
  texturedMaterial,
  texturesOf,
  type ExportedTexture,
  type ModelTextures,
} from "./model-textures";
import { Animator, toClips, type ExportedAnimations, type ModelAnimations } from "./model-animations";
import { mergeParts, type ExportedModel, type ExportedPart } from "./model-merge";
import { addWaveColors, type ExportedWaveColors } from "./penance-shades";
import { rigLoader, type RigLoader } from "./rig/rig-loader";
import { ROLES, type Role } from "../../../sim/game";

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
  attackerDispenser: "attacker-dispenser",
  redEgg: "red-egg",
  greenEgg: "green-egg",
  blueEgg: "blue-egg",
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
  kebbitClaws: "kebbit-claws",
  blackDhideVambraces: "black-dhide-vambraces",
  tinderbox: "tinderbox",
  jogreBones: "jogre-bones",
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
  stunBirds: "stun-birds",
  bulletArrowFlight: "projectile-bullet-arrow",
  fieldArrowFlight: "projectile-field-arrow",
  bluntArrowFlight: "projectile-blunt-arrow",
  barbedArrowFlight: "projectile-barbed-arrow",
  venatorFlight: "projectile-venator",
  venatorBounceFlight: "projectile-venator-bounce",
  msbSpecFlight: "projectile-msb-spec",
  dartFlight: "projectile-dart",
  rangerArrowFlight: "projectile-ranger-arrow",
} as const;

// models with animations, which the cache export writes to <file>.anims.json
const ANIMATED: readonly CacheModelName[] = [
  "runner",
  "healer",
  "fighter",
  "ranger",
  "eggLauncher",
  "dispenser",
  "healerDispenser",
  "attackerDispenser",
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
  "stunBirds",
  "venatorFlight",
  "venatorBounceFlight",
  "dartFlight",
  "rangerArrowFlight",
];

// the penance, whose export also has each wave's colors in <file>-waves.json
const PENANCE: readonly CacheModelName[] = ["runner", "healer", "fighter", "ranger"];

export type CacheModelName = keyof typeof MODEL_FILES;
export type CacheModels = Partial<Record<CacheModelName, BufferGeometry>>;
export type CacheAnimations = Partial<Record<CacheModelName, ModelAnimations>>;

/** A model loaded on demand, with its animations if it has any. */
export interface LoadedModel {
  readonly geometry: BufferGeometry;
  readonly animations: ModelAnimations | undefined;
}

/**
 * Loads model files with their animations as one model (e.g. a loadout and its cape), or returns null when the export
 * lacks any of them.
 */
export type ModelLoader = (files: readonly string[]) => Promise<LoadedModel | null>;

// the light the client gives textured faces runs up to this
const MAX_TEXTURE_LIGHT = 127;

/** Each role's model without gear, or null when the export has none. */
export type RoleModels = Readonly<Record<Role, LoadedModel | null>>;

/** The loaded models, and the loaders of those the view only needs sometimes. */
export interface LoadedCacheModels {
  readonly models: CacheModels;
  readonly animations: CacheAnimations;
  readonly roles: RoleModels;
  readonly loadModel: ModelLoader;
  readonly loadRig: RigLoader;
}

/**
 * Loads the models and animations internal/art-tools/cache-export wrote from the local game cache, in colors at the
 * client's brightness setting. Anything missing falls back to stand-in shapes, or a still model.
 */
export async function loadCacheModels(sceneBrightness: Promise<number>): Promise<LoadedCacheModels> {
  const names = Object.keys(MODEL_FILES) as CacheModelName[];
  const loadingFiles = Promise.all(names.map(fetchModelFiles));
  const loadRig = rigLoader(fetchJson, async (model, clips) => {
    const brightness = await sceneBrightness;
    return {
      geometry: toGeometry(model, new ClientColors(brightness), await texturesFor(model, brightness)),
      animations: { indices: model.indices, clips },
    };
  });
  const loadingRoles = Promise.all(
    ROLES.map(async (role) => [role, await loadRig({ role, worn: [], use: "worn" })] as const),
  );
  const brightness = await sceneBrightness;
  const models: CacheModels = {};
  const animations: CacheAnimations = {};
  const palette = new ClientColors(brightness);
  await Promise.all(
    (await loadingFiles).map(async ({ name, model, waveColors, clips }) => {
      if (model === null) {
        return;
      }
      const geometry = toGeometry(model, palette, await texturesFor(model, brightness));
      models[name] = geometry;
      if (waveColors !== null) {
        addWaveColors(geometry, waveColors, palette);
      }
      if (clips !== null) {
        animations[name] = { indices: model.indices, clips: toClips(clips) };
      }
    }),
  );
  return {
    models,
    animations,
    roles: Object.fromEntries(await loadingRoles) as RoleModels,
    loadModel: (files) => loadModel(files, palette),
    loadRig,
  };
}

async function fetchModelFiles(name: CacheModelName) {
  const file = MODEL_FILES[name];
  const [model, waveColors, clips] = await Promise.all([
    fetchJson<ExportedModel>(file),
    PENANCE.includes(name) ? fetchJson<ExportedWaveColors>(`${file}-waves`) : null,
    ANIMATED.includes(name) ? fetchJson<ExportedAnimations>(`${file}.anims`) : null,
  ]);
  return { name, model, waveColors, clips };
}

// the textures exported once each, shared by the models that draw with them
const exportedTextures = new Map<number, Promise<ExportedTexture | null>>();

async function texturesFor(model: ExportedModel, brightness: number): Promise<ModelTextures | undefined> {
  if (model.textures === undefined) {
    return undefined;
  }
  const loaded = await Promise.all(
    model.textures.map((id) => {
      let texture = exportedTextures.get(id);
      if (texture === undefined) {
        texture = fetchJson<ExportedTexture>(`texture-${id}`);
        exportedTextures.set(id, texture);
      }
      return texture;
    }),
  );
  const textures = loaded.filter((texture) => texture !== null);
  return textures.length === loaded.length ? modelTextures(textures, brightness) : undefined;
}

// each file the view loaded on demand, shared by the models merged from it
const loadedParts = new Map<string, Promise<ExportedPart | null>>();

// a model the 3D view only needs sometimes (e.g. an attacker's loadout), loaded the first time it shows
async function loadModel(files: readonly string[], palette: ClientColors): Promise<LoadedModel | null> {
  const parts = await Promise.all(files.map(loadPart));
  if (parts.some((part) => part === null)) {
    return null;
  }
  const { model, animations: clips } = mergeParts(parts as ExportedPart[]);
  const animations = clips === null ? undefined : { indices: model.indices, clips: toClips(clips) };
  return { geometry: toGeometry(model, palette, await texturesFor(model, palette.brightness)), animations };
}

function loadPart(file: string): Promise<ExportedPart | null> {
  let part = loadedParts.get(file);
  if (part === undefined) {
    part = Promise.all([fetchJson<ExportedModel>(file), fetchJson<ExportedAnimations>(`${file}.anims`)]).then(
      ([model, animations]) => (model === null ? null : { model, animations }),
    );
    loadedParts.set(file, part);
  }
  return part;
}

function fetchJson<T>(file: string): Promise<T | null> {
  return fetchClientJson<T>(`cache-models/${file}.json`);
}

function toGeometry(model: ExportedModel, palette: ClientColors, textures: ModelTextures | undefined): BufferGeometry {
  const { vertices, indices, hsl, alphas } = model;
  const positions = indices.flatMap((vertex) => [
    vertices[vertex * 3]!,
    vertices[vertex * 3 + 1]!,
    vertices[vertex * 3 + 2]!,
  ]);
  const layers = textures === undefined ? undefined : model.layers;
  const colors = hsl.flatMap((corner, i) => {
    const { r, g, b } = (layers?.[i] ?? -1) >= 0 ? textureLight(corner) : palette.color(corner);
    return alphas === undefined ? [r, g, b] : [r, g, b, alphas[i]!];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, alphas === undefined ? 3 : 4));
  if (textures !== undefined && layers !== undefined && model.uvs !== undefined) {
    geometry.setAttribute("texLayer", new Float32BufferAttribute(layers, 1));
    geometry.setAttribute("texUv", new Float32BufferAttribute(model.uvs, 2));
    geometry.userData.textures = textures;
  }
  if (model.priorities !== undefined) {
    geometry.userData.priorities = Uint8Array.from(model.priorities);
  }
  return geometry;
}

// a textured face's light scales its texels, as gray in the display's colors
function textureLight(light: number): Color {
  const level = light / MAX_TEXTURE_LIGHT;
  return new Color().setRGB(level, level, level, SRGBColorSpace);
}

/** Returns a mesh of a cache model in the colors the client lit it with, so scene lights don't touch it. */
export function modelMesh(geometry: BufferGeometry): Mesh {
  const textures = texturesOf(geometry);
  return new Mesh(
    geometry,
    textures === undefined ? new MeshBasicMaterial({ vertexColors: true }) : texturedMaterial(textures),
  );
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
