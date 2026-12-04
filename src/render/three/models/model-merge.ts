import type { ExportedAnimations } from "./model-animations";

/** A model as the cache export writes it, in its JSON file. */
export interface ExportedModel {
  /** Each vertex's x, y and z in tiles. */
  readonly vertices: number[];
  /** The vertex at each triangle corner. */
  readonly indices: number[];
  /** Packed HSL colors, lit as the client lights the model, one per triangle corner. */
  readonly hsl: number[];
  /** Opacities from 0 to 1, one per triangle corner, on models with translucent faces. */
  readonly alphas?: number[];
  /** Each face's render priority, which orders an actor's faces as the client draws them. */
  readonly priorities?: number[];
  /** The texture ids a textured model draws with. Its textured corners' hsl is only a light from 2 to 126. */
  readonly textures?: number[];
  /** Each triangle corner's index among the textures, or -1 for an untextured face. */
  readonly layers?: number[];
  /** Each triangle corner's texture u and v. */
  readonly uvs?: number[];
}

/** A model file's contents and its animations, if it has any. */
export interface ExportedPart {
  readonly model: ExportedModel;
  readonly animations: ExportedAnimations | null;
}

/**
 * Returns the parts as one model, as the client merges a player's worn items. The first part names the clips, and the
 * others join each clip by its sequence id (e.g. a cape exported with clips named by sequence).
 */
export function mergeParts(parts: readonly ExportedPart[]): ExportedPart {
  if (parts.length === 1) {
    return parts[0]!;
  }
  return { model: mergeModels(parts.map(({ model }) => model)), animations: mergeAnimations(parts) };
}

function mergeModels(models: readonly ExportedModel[]): ExportedModel {
  const textures = [...new Set(models.flatMap((model) => model.textures ?? []))];
  const translucent = models.some((model) => model.alphas !== undefined);
  let offset = 0;
  const indices: number[] = [];
  for (const model of models) {
    indices.push(...model.indices.map((vertex) => vertex + offset));
    offset += model.vertices.length / 3;
  }
  const corners = (model: ExportedModel, fill: number) => model.indices.map(() => fill);
  return {
    vertices: models.flatMap((model) => model.vertices),
    indices,
    hsl: models.flatMap((model) => model.hsl),
    ...(translucent ? { alphas: models.flatMap((model) => model.alphas ?? corners(model, 1)) } : {}),
    priorities: models.flatMap((model) => model.priorities ?? model.indices.filter((_, i) => i % 3 === 0).map(() => 0)),
    ...(textures.length === 0
      ? {}
      : {
          textures,
          layers: models.flatMap(
            (model) =>
              model.layers?.map((layer) => (layer < 0 ? layer : textures.indexOf(model.textures![layer]!))) ??
              corners(model, -1),
          ),
          uvs: models.flatMap((model) => model.uvs ?? [...corners(model, 0), ...corners(model, 0)]),
        }),
  };
}

// each of the first part's clips with the other parts' frames of the same sequence appended, leaving out clips another
// part lacks. Clips that play over movement (blends) aren't merged.
function mergeAnimations(parts: readonly ExportedPart[]): ExportedAnimations | null {
  const [first, ...rest] = parts;
  if (first?.animations === null || first === undefined) {
    return null;
  }
  const merged: ExportedAnimations = {};
  for (const [name, clip] of Object.entries(first.animations)) {
    const others = rest.map(({ animations }) =>
      Object.values(animations ?? {}).find((other) => other.sequence === clip.sequence),
    );
    if (clip.sequence === undefined || clip.blends !== undefined || others.some((other) => other === undefined)) {
      continue;
    }
    const clips = [clip, ...others.map((other) => other!)];
    const fades = clips.some((part) => part.alphas !== undefined);
    merged[name as keyof ExportedAnimations] = {
      sequence: clip.sequence,
      lengths: clip.lengths,
      frames: clip.frames.map((_, frame) => clips.flatMap((part) => part.frames[frame] ?? part.frames.at(-1)!)),
      ...(fades
        ? {
            alphas: clip.frames.map((_, frame) =>
              clips.flatMap((part, i) => part.alphas?.[frame] ?? faceOpacities(parts[i]!.model)),
            ),
          }
        : {}),
    };
  }
  return merged;
}

// a model's own opacity per face
function faceOpacities(model: ExportedModel): number[] {
  const faces = model.indices.length / 3;
  return Array.from({ length: faces }, (_, face) => model.alphas?.[face * 3] ?? 1);
}
