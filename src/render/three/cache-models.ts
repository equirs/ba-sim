import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from "three";

// the cache export writes one file per model, named as the 3D view uses them
const MODEL_FILES = {
  runner: "runner",
  brokenTrap: "trap-0",
  damagedTrap: "trap-1",
  trap: "trap-2",
  dispenser: "dispenser",
  crackers: "crackers",
  tofu: "tofu",
  worms: "worms",
  logs: "logs",
  hammer: "hammer",
  player: "player",
  imcandoHammer: "imcando-hammer",
} as const;

export type CacheModelName = keyof typeof MODEL_FILES;
export type CacheModels = Partial<Record<CacheModelName, BufferGeometry>>;

interface ExportedModel {
  readonly positions: number[];
  /** sRGB colors from 0 to 1, one per vertex. */
  readonly colors: number[];
}

/**
 * Loads the models dev/cache-export wrote from the local game cache. Only the dev server has them, since they are
 * Jagex's art; anything missing falls back to stand-in shapes.
 */
export async function loadCacheModels(): Promise<CacheModels> {
  if (!import.meta.env.DEV) {
    return {};
  }
  const entries = await Promise.all(
    Object.entries(MODEL_FILES).map(async ([name, file]) => [name, await fetchModel(file)] as const),
  );
  return Object.fromEntries(entries.filter(([, geometry]) => geometry !== null));
}

async function fetchModel(file: string): Promise<BufferGeometry | null> {
  try {
    const response = await fetch(`dev/cache-models/${file}.json`);
    return response.ok ? toGeometry((await response.json()) as ExportedModel) : null;
  } catch {
    return null;
  }
}

function toGeometry({ positions, colors }: ExportedModel): BufferGeometry {
  const linear = new Color();
  const linearColors = colors.map((value, i) => {
    if (i % 3 === 0) {
      linear.setRGB(colors[i]!, colors[i + 1]!, colors[i + 2]!).convertSRGBToLinear();
    }
    return [linear.r, linear.g, linear.b][i % 3]!;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(linearColors, 3));
  // each face has its own vertices, so the normals come out flat
  geometry.computeVertexNormals();
  return geometry;
}

/** Returns a mesh of a cache model, in its own colors. Tinting the material darkens them, e.g. for a dying runner. */
export function modelMesh(geometry: BufferGeometry): Mesh {
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
}
