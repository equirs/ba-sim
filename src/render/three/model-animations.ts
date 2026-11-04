import type { BufferGeometry, Mesh } from "three";

const CYCLE_SECONDS = 0.02;

export type ClipName =
  | "stand"
  | "walk"
  | "walk-back"
  | "walk-left"
  | "walk-right"
  | "turn"
  | "run"
  | "repair"
  | "stock"
  | "emote"
  | "reach"
  | "death"
  | "play";

/** The animations the cache export wrote for a model: each frame's vertices, held for its length in client cycles. */
export type ExportedAnimations = Partial<Record<ClipName, { readonly lengths: number[]; readonly frames: number[][] }>>;

export interface Clip {
  readonly lengths: readonly number[];
  readonly frames: readonly Float32Array[];
  readonly seconds: number;
}

export interface ModelAnimations {
  /** The vertex at each triangle corner of the model's geometry. */
  readonly indices: readonly number[];
  readonly clips: Partial<Record<ClipName, Clip>>;
}

export function toClips(exported: ExportedAnimations): Partial<Record<ClipName, Clip>> {
  const clips: Partial<Record<ClipName, Clip>> = {};
  for (const [name, { lengths, frames }] of Object.entries(exported)) {
    const cycles = lengths.reduce((sum, length) => sum + length, 0);
    clips[name as ClipName] = {
      lengths,
      frames: frames.map((frame) => new Float32Array(frame)),
      seconds: cycles * CYCLE_SECONDS,
    };
  }
  return clips;
}

/** What a model is doing: a clip, and how far into it. Clips that don't loop hold their last frame. */
export interface Pose {
  readonly clip: ClipName;
  readonly seconds: number;
  readonly loop: boolean;
}

/**
 * Poses a mesh with its model's animation frames, stepping from frame to frame as the client does. The mesh needs a
 * geometry of its own.
 */
export class Animator {
  private shown: Float32Array | null = null;

  constructor(
    readonly mesh: Mesh,
    private readonly animations: ModelAnimations,
  ) {}

  /** Shows the pose's frame, or the model's own shape when it has no such clip. */
  show({ clip, seconds, loop }: Pose): void {
    const found = this.animations.clips[clip];
    if (found === undefined) {
      return;
    }
    const frame = found.frames[frameAt(found, seconds, loop)]!;
    if (frame !== this.shown) {
      this.shown = frame;
      setVertices(this.mesh.geometry, this.animations.indices, frame);
    }
  }
}

/** Returns the index of the clip's frame showing at the time into it. */
export function frameAt(clip: Clip, seconds: number, loop: boolean): number {
  const elapsed = Math.max(0, loop ? seconds % clip.seconds : Math.min(seconds, clip.seconds));
  let cycles = Math.floor(elapsed / CYCLE_SECONDS);
  for (let i = 0; i < clip.lengths.length; i++) {
    cycles -= clip.lengths[i]!;
    if (cycles < 0) {
      return i;
    }
  }
  return clip.lengths.length - 1;
}

function setVertices(geometry: BufferGeometry, indices: readonly number[], vertices: Float32Array): void {
  const position = geometry.getAttribute("position");
  indices.forEach((vertex, corner) =>
    position.setXYZ(corner, vertices[vertex * 3]!, vertices[vertex * 3 + 1]!, vertices[vertex * 3 + 2]!),
  );
  position.needsUpdate = true;
  // each face has its own corners, so the normals stay flat
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}
