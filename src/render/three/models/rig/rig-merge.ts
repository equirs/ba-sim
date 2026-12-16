import type { ExportedModel } from "../model-merge";
import type { PoseTarget } from "./frame-pose";
import type { ExportedRig } from "./rig-data";

const APPEARANCE_SLOTS = 12;
const FINE = 128;

/** A worn part: the slot it fills, the slots it hides, and its rig. */
export interface WornPart {
  readonly slot: number;
  readonly hides: readonly number[];
  readonly rig: ExportedRig;
}

/** The parts the client draws, merged into one model in slot order, with what posing and fading it needs. */
export interface MergedRig {
  /** The model at rest, in tiles with y up and north along -z, as the view draws it. */
  readonly model: ExportedModel;
  readonly target: PoseTarget;
  /** Each drawn face's own transparency, and its alpha label or -1. */
  readonly faceAlphas: Int32Array;
  readonly alphaLabels: Int32Array;
}

/**
 * Returns the parts dressed as the client dresses a player: each slot shows its worn part, or else its kit unless a worn
 * item hides that slot. Held parts (e.g. an emote's prop) fill their slot over what is worn there, and a null empties it.
 */
export function dress(
  worn: readonly WornPart[],
  kits: ReadonlyMap<number, ExportedRig>,
  held: ReadonlyMap<number, ExportedRig | null>,
): ExportedRig[] {
  const bySlot: (ExportedRig | null)[] = Array.from({ length: APPEARANCE_SLOTS }, () => null);
  const hidden = new Set<number>();
  for (const part of worn) {
    bySlot[part.slot] = part.rig;
    part.hides.forEach((slot) => hidden.add(slot));
  }
  held.forEach((rig, slot) => (bySlot[slot] = rig));
  return bySlot.flatMap((rig, slot) => {
    if (rig !== null) {
      return [rig];
    }
    const kit = held.has(slot) || hidden.has(slot) ? undefined : kits.get(slot);
    return kit === undefined ? [] : [kit];
  });
}

/** Returns the dressed parts as one model. A part without labels takes a label one past every part's last. */
export function mergeRigs(parts: readonly ExportedRig[]): MergedRig {
  const unmoved = Math.max(0, ...parts.map((part) => Math.max(...part.labels) + 1));
  const rest = Int32Array.from(parts.flatMap((part) => part.vertices));
  const labels = parts.flatMap((part) => part.labels.map((label) => (label < 0 ? unmoved : label)));
  const groups = Array.from({ length: Math.max(0, ...labels) + 1 }, () => [] as number[]);
  labels.forEach((label, vertex) => groups[label]!.push(vertex));
  return {
    model: restModel(parts, rest),
    target: { rest, groups: groups.map((group) => Int32Array.from(group)) },
    faceAlphas: Int32Array.from(parts.flatMap((part) => part.faceAlphas ?? faces(part, 0))),
    alphaLabels: Int32Array.from(parts.flatMap((part) => part.alphaLabels ?? faces(part, -1))),
  };
}

/** Returns vertices in model units as tiles, with y up and north along -z. */
export function toTiles(vertices: Int32Array): Float32Array {
  const tiles = new Float32Array(vertices.length);
  for (let i = 0; i < vertices.length; i += 3) {
    tiles[i] = vertices[i]! / FINE;
    tiles[i + 1] = -vertices[i + 1]! / FINE;
    tiles[i + 2] = -vertices[i + 2]! / FINE;
  }
  return tiles;
}

function restModel(parts: readonly ExportedRig[], rest: Int32Array): ExportedModel {
  const textures = [...new Set(parts.flatMap((part) => part.textures ?? []))];
  const indices: number[] = [];
  let offset = 0;
  for (const part of parts) {
    indices.push(...part.indices.map((vertex) => vertex + offset));
    offset += part.vertices.length / 3;
  }
  const corners = (part: ExportedRig, fill: number) => part.indices.map(() => fill);
  // the view leaves alpha out when every drawn face is opaque or nearly clear, as the export does
  const translucent = parts.some((part) => part.faceAlphas?.some((alpha) => alpha > 0 && alpha < 254) ?? false);
  return {
    vertices: [...toTiles(rest)],
    indices,
    hsl: parts.flatMap((part) => part.hsl),
    priorities: parts.flatMap((part) => part.priorities),
    ...(translucent ? { alphas: parts.flatMap((part) => cornerOpacities(part)) } : {}),
    ...(textures.length === 0
      ? {}
      : {
          textures,
          layers: parts.flatMap(
            (part) =>
              part.layers?.map((layer) => (layer < 0 ? layer : textures.indexOf(part.textures![layer]!))) ??
              corners(part, -1),
          ),
          uvs: parts.flatMap((part) => part.uvs ?? [...corners(part, 0), ...corners(part, 0)]),
        }),
  };
}

// each drawn face's opacity, once per corner
function cornerOpacities(part: ExportedRig): number[] {
  return faces(part, 0).flatMap((_, face) => {
    const opacity = 1 - (part.faceAlphas?.[face] ?? 0) / 255;
    return [opacity, opacity, opacity];
  });
}

function faces(part: ExportedRig, fill: number): number[] {
  return Array.from({ length: part.indices.length / 3 }, () => fill);
}
