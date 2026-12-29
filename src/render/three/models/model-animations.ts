import { CustomBlending, Float32BufferAttribute, type BufferGeometry, type Material, type Mesh } from "three";

const CYCLE_SECONDS = 0.02;

export type ClipName =
  | "shoot"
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
  | "shrink"
  | "preach"
  | "scan"
  | "stroke"
  | "stay"
  | "fetch"
  | "uri"
  | "skillcape"
  | "reach"
  | "low-alch"
  | "high-alch"
  | "attack"
  | "spec"
  | "death"
  | "play";

/**
 * The animations the cache export wrote for a model: each frame's vertices, held for its length in client cycles. Clips
 * that fade also list each face's opacity per frame.
 */
export type ExportedAnimations = Partial<
  Record<
    ClipName,
    {
      readonly sequence?: number;
      readonly lengths: number[];
      readonly frames: number[][];
      readonly blends?: Partial<Record<BlendPose, number[][][]>>;
      readonly alphas?: number[][];
    }
  >
>;

/** The movement poses a sequence is baked over. */
export type BlendPose = "stand" | "walk" | "run";

/** Returns the vertices of a sequence's frame over a movement clip's frame. */
export type Blend = (frame: number, poseFrame: number) => Float32Array;

export interface Clip {
  /** The cache's sequence id, which matches a worn cape's clips to a loadout's. */
  readonly sequence?: number;
  readonly lengths: readonly number[];
  readonly frames: readonly Float32Array[];
  readonly seconds: number;
  /** A sequence the client plays over movement has a blend for each movement clip that changes how it looks. */
  readonly blends?: Partial<Record<ClipName, Blend>> | undefined;
  /** Each frame's face opacities, from 0 to 1, for a clip that fades, e.g. a death. */
  readonly alphas?: readonly Float32Array[];
}

export interface ModelAnimations {
  /** The vertex at each triangle corner of the model's geometry. */
  readonly indices: readonly number[];
  readonly clips: Partial<Record<ClipName, Clip>>;
}

export function toClips(exported: ExportedAnimations): Partial<Record<ClipName, Clip>> {
  const clips: Partial<Record<ClipName, Clip>> = {};
  for (const [name, { sequence, lengths, frames, blends, alphas }] of Object.entries(exported)) {
    const cycles = lengths.reduce((sum, length) => sum + length, 0);
    clips[name as ClipName] = {
      ...(sequence === undefined ? {} : { sequence }),
      lengths,
      frames: frames.map((frame) => new Float32Array(frame)),
      seconds: cycles * CYCLE_SECONDS,
      ...(blends === undefined ? {} : { blends: toBlends(blends) }),
      ...(alphas === undefined ? {} : { alphas: alphas.map((frame) => new Float32Array(frame)) }),
    };
  }
  return clips;
}

function toBlends(blends: Partial<Record<BlendPose, number[][][]>>): NonNullable<Clip["blends"]> {
  const converted: Partial<Record<BlendPose, Blend>> = {};
  for (const [pose, rows] of Object.entries(blends)) {
    const frames = rows.map((row) => row.map((frame) => new Float32Array(frame)));
    converted[pose as BlendPose] = (frame, poseFrame) => frames[frame]![poseFrame]!;
  }
  return converted;
}

/** What a model is doing: a clip, and how far into it. Clips that don't loop hold their last frame. */
export interface Pose {
  readonly clip: ClipName;
  readonly seconds: number;
  readonly loop: boolean;
  /** A sequence playing over the clip, and how far into it. */
  readonly over?: { readonly clip: ClipName; readonly seconds: number };
}

// a frame's vertices, and its face opacities if its clip fades
interface Frame {
  readonly vertices: Float32Array;
  readonly alphas: Float32Array | null;
}

/**
 * Poses a mesh with its model's animation frames, stepping from frame to frame as the client does. The mesh needs a
 * geometry of its own.
 */
export class Animator {
  private shown: Float32Array | null = null;
  // the model's own face opacities, which frames of clips that don't fade show
  private readonly ownAlphas: Float32Array | null = null;
  private shownAlphas: Float32Array | null = null;
  // whether a fade made the material blend
  private blending = false;

  constructor(
    readonly mesh: Mesh,
    private readonly animations: ModelAnimations,
  ) {
    if (Object.values(animations.clips).some((clip) => clip.alphas !== undefined)) {
      this.ownAlphas = withAlpha(mesh.geometry);
      this.shownAlphas = this.ownAlphas;
    }
  }

  /** Returns how long the clip plays, or undefined when the model has no such clip. */
  clipSeconds(clip: ClipName): number | undefined {
    return this.animations.clips[clip]?.seconds;
  }

  /** Shows the pose's frame, or the model's own shape when it has no such clip. */
  show(pose: Pose): void {
    const frame = this.frameOf(pose);
    if (frame === null) {
      return;
    }
    if (frame.vertices !== this.shown) {
      this.shown = frame.vertices;
      setVertices(this.mesh.geometry, this.animations.indices, frame.vertices);
    }
    const alphas = frame.alphas ?? this.ownAlphas;
    if (alphas !== null && alphas !== this.shownAlphas) {
      this.shownAlphas = alphas;
      this.setAlphas(alphas);
    }
  }

  // blends the model with what's behind it while a fade shows, leaving a material that already blends as it is
  private setAlphas(alphas: Float32Array): void {
    const color = this.mesh.geometry.getAttribute("color");
    alphas.forEach((alpha, face) => [0, 1, 2].forEach((corner) => color.setW(face * 3 + corner, alpha)));
    color.needsUpdate = true;
    const material = this.mesh.material as Material;
    const seeThrough = alphas.some((alpha) => alpha < 1);
    if (seeThrough && !blendsAlready(material)) {
      this.blending = true;
      material.transparent = true;
      material.needsUpdate = true;
    } else if (!seeThrough && this.blending) {
      this.blending = false;
      material.transparent = false;
      material.needsUpdate = true;
    }
  }

  private frameOf(pose: Pose): Frame | null {
    const { clips } = this.animations;
    const { over } = pose;
    const sequence = over === undefined ? undefined : clips[over.clip];
    if (over !== undefined && sequence !== undefined) {
      const vertices = this.blended(pose, sequence, over.seconds);
      return vertices === null ? this.frameOf({ ...over, loop: false }) : { vertices, alphas: null };
    }
    const { clip, seconds, loop } = pose;
    const found = clips[clip];
    if (found === undefined) {
      return null;
    }
    const index = frameAt(found, seconds, loop);
    return { vertices: found.frames[index]!, alphas: found.alphas?.[index] ?? null };
  }

  // the sequence's frame over the pose's, or null when the sequence shows alone
  private blended({ clip, seconds, loop }: Pose, sequence: Clip, played: number): Float32Array | null {
    const name = sequence.blends?.[clip] === undefined ? blendPoseOf(clip) : clip;
    const blend = sequence.blends?.[name];
    const pose = this.animations.clips[name];
    if (blend === undefined || pose === undefined) {
      return null;
    }
    return blend(frameAt(sequence, played, false), frameAt(pose, seconds, loop));
  }
}

// baked sequences show the walk's legs for sidesteps and the standing ones for turning, since only three poses are baked
function blendPoseOf(clip: ClipName): BlendPose {
  if (clip === "run") {
    return "run";
  }
  return clip === "walk" || clip.startsWith("walk-") ? "walk" : "stand";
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
  geometry.computeBoundingSphere();
}

// gives the geometry's colors an alpha if they lack one, and returns each face's opacity
function withAlpha(geometry: BufferGeometry): Float32Array {
  let color = geometry.getAttribute("color");
  if (color.itemSize === 3) {
    const rgba = new Float32Array(color.count * 4);
    for (let i = 0; i < color.count; i++) {
      rgba.set([color.getX(i), color.getY(i), color.getZ(i), 1], i * 4);
    }
    color = new Float32BufferAttribute(rgba, 4);
    geometry.setAttribute("color", color);
  }
  const opacities = new Float32Array(color.count / 3);
  opacities.forEach((_, face) => (opacities[face] = color.getW(face * 3)));
  return opacities;
}

// whether the material blends without the animator, e.g. one that blends in the opaque pass to draw under the actors
function blendsAlready(material: Material): boolean {
  return material.transparent || material.blending === CustomBlending;
}
