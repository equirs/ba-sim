import type { Frame, Framemap } from "./rig-data";

// the client's sine table: 2048 steps a turn, scaled by 65536
const SINE = Int32Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.sin((i * Math.PI) / 1024)));
const COSINE = Int32Array.from({ length: 2048 }, (_, i) => Math.trunc(65536 * Math.cos((i * Math.PI) / 1024)));
const ORIGIN = 0;
const TRANSLATE = 1;
const ROTATE = 2;
const SCALE = 3;
const ALPHA = 5;

/** A merged model's rest vertices, x, y and z in threes, and the vertices with each label. */
export interface PoseTarget {
  readonly rest: Int32Array;
  readonly groups: readonly Int32Array[];
}

// one transform: the vertices it moves and its x, y and z
interface Transform {
  readonly vertices: Int32Array;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Returns the vertices posed by the frame, as the client poses a merged model (RuneLite's ModelDefinition.animate): an
 * origin transform sets the pivot to the middle of its labels' vertices across the whole model, and the transforms after
 * it turn and scale about that pivot. Integer math, as the client's.
 */
export function posedVertices(target: PoseTarget, frame: Frame, framemap: Framemap): Int32Array {
  const v = Int32Array.from(target.rest);
  const pivot = [0, 0, 0];
  const { transforms } = frame;
  for (let i = 0; i < transforms.length; i += 4) {
    const group = transforms[i]!;
    const vertices = groupVertices(target, framemap, group);
    const transform = { vertices, x: transforms[i + 1]!, y: transforms[i + 2]!, z: transforms[i + 3]! };
    applyTransform(framemap.types[group]!, v, transform, pivot);
  }
  return v;
}

// the vertices a framemap group moves in the target, once per target, group and framemap
const groupCache = new WeakMap<PoseTarget, WeakMap<Framemap, Map<number, Int32Array>>>();

function groupVertices(target: PoseTarget, framemap: Framemap, group: number): Int32Array {
  let byMap = groupCache.get(target);
  if (byMap === undefined) {
    byMap = new WeakMap();
    groupCache.set(target, byMap);
  }
  let byGroup = byMap.get(framemap);
  if (byGroup === undefined) {
    byGroup = new Map();
    byMap.set(framemap, byGroup);
  }
  let vertices = byGroup.get(group);
  if (vertices === undefined) {
    const labels = framemap.maps[group]!.filter((label) => label < target.groups.length);
    vertices = Int32Array.from(labels.flatMap((label) => [...target.groups[label]!]));
    byGroup.set(group, vertices);
  }
  return vertices;
}

function applyTransform(type: number, v: Int32Array, transform: Transform, pivot: number[]): void {
  if (type === ORIGIN) {
    setPivot(v, transform, pivot);
  } else if (type === TRANSLATE) {
    for (const vertex of transform.vertices) {
      v[vertex * 3] = v[vertex * 3]! + transform.x;
      v[vertex * 3 + 1] = v[vertex * 3 + 1]! + transform.y;
      v[vertex * 3 + 2] = v[vertex * 3 + 2]! + transform.z;
    }
  } else if (type === ROTATE) {
    transform.vertices.forEach((vertex) => rotate(v, vertex * 3, transform, pivot));
  } else if (type === SCALE) {
    transform.vertices.forEach((vertex) => scale(v, vertex * 3, transform, pivot));
  }
}

// the middle of the vertices, truncated as the client's integer division, plus the transform's offset
function setPivot(v: Int32Array, { vertices, x, y, z }: Transform, pivot: number[]): void {
  let [sumX, sumY, sumZ] = [0, 0, 0];
  for (const vertex of vertices) {
    sumX += v[vertex * 3]!;
    sumY += v[vertex * 3 + 1]!;
    sumZ += v[vertex * 3 + 2]!;
  }
  const count = vertices.length;
  const middle = (sum: number) => (count > 0 ? Math.trunc(sum / count) : 0);
  pivot[0] = x + middle(sumX);
  pivot[1] = y + middle(sumY);
  pivot[2] = z + middle(sumZ);
}

// turns about z, then x, then y, by eighths of the transform's bytes in 2048ths of a turn
function rotate(v: Int32Array, at: number, transform: Transform, pivot: number[]): void {
  let x = v[at]! - pivot[0]!;
  let y = v[at + 1]! - pivot[1]!;
  let z = v[at + 2]! - pivot[2]!;
  const [rx, ry, rz] = [transform.x, transform.y, transform.z].map((turn) => (turn & 255) * 8) as [
    number,
    number,
    number,
  ];
  if (rz !== 0) {
    const [s, c] = [SINE[rz]!, COSINE[rz]!];
    const turned = (Math.imul(s, y) + Math.imul(c, x)) >> 16;
    y = (Math.imul(c, y) - Math.imul(s, x)) >> 16;
    x = turned;
  }
  if (rx !== 0) {
    const [s, c] = [SINE[rx]!, COSINE[rx]!];
    const turned = (Math.imul(c, y) - Math.imul(s, z)) >> 16;
    z = (Math.imul(s, y) + Math.imul(c, z)) >> 16;
    y = turned;
  }
  if (ry !== 0) {
    const [s, c] = [SINE[ry]!, COSINE[ry]!];
    const turned = (Math.imul(s, z) + Math.imul(c, x)) >> 16;
    z = (Math.imul(c, z) - Math.imul(s, x)) >> 16;
    x = turned;
  }
  v[at] = x + pivot[0]!;
  v[at + 1] = y + pivot[1]!;
  v[at + 2] = z + pivot[2]!;
}

// scales about the pivot by 128ths
function scale(v: Int32Array, at: number, { x, y, z }: Transform, pivot: number[]): void {
  [x, y, z].forEach((factor, axis) => {
    const from = v[at + axis]! - pivot[axis]!;
    v[at + axis] = Math.trunc(Math.imul(factor, from) / 128) + pivot[axis]!;
  });
}

/**
 * Returns each face's transparency in the frame, 0 opaque to 255 clear: its own, plus 8 per unit of each alpha transform
 * on its alpha label, clamped after each.
 */
export function faceAlphas(own: Int32Array, labels: Int32Array, frame: Frame, framemap: Framemap): Int32Array {
  const alphas = Int32Array.from(own);
  const { transforms } = frame;
  for (let i = 0; i < transforms.length; i += 4) {
    const group = transforms[i]!;
    if (framemap.types[group] !== ALPHA) {
      continue;
    }
    const listed = new Set(framemap.maps[group]);
    const step = transforms[i + 1]! * 8;
    labels.forEach((label, face) => {
      if (label >= 0 && listed.has(label)) {
        alphas[face] = Math.max(0, Math.min(255, alphas[face]! + step));
      }
    });
  }
  return alphas;
}

/** Returns whether any of the frames changes face alpha. */
export function fades(frames: readonly Frame[], framemaps: (id: number) => Framemap): boolean {
  return frames.some(({ framemap, transforms }) => {
    const { types } = framemaps(framemap);
    return transforms.some((group, i) => i % 4 === 0 && types[group] === ALPHA);
  });
}
