import type { Clip, ClipName } from "../model-animations";
import { faceAlphas, fades, posedVertices } from "./frame-pose";
import { rigBlends } from "./rig-blends";
import type { ClipTable, Frame, RigSequences } from "./rig-data";
import { toTiles, type MergedRig } from "./rig-merge";

const CYCLE_SECONDS = 0.02;

/**
 * Returns the merged model's clips: each named sequence's frames posed as the client poses them. A clip poses its
 * frames the first time the view reads them, so gear that never plays a clip costs nothing for it.
 */
export function rigClips(rig: MergedRig, table: ClipTable, sequences: RigSequences): Partial<Record<ClipName, Clip>> {
  const posed = new Map<number, Float32Array>();
  const framemap = (id: number) => sequences.framemaps[id]!;
  const pose = (frame: Frame) => toTiles(posedVertices(rig.target, frame, framemap(frame.framemap)));
  const vertices = (id: number) => {
    let frame = posed.get(id);
    if (frame === undefined) {
      frame = pose(sequences.frames[id]!);
      posed.set(id, frame);
    }
    return frame;
  };
  const clips: Partial<Record<ClipName, Clip>> = {};
  for (const [name, id] of Object.entries(table) as [ClipName, number][]) {
    const sequence = sequences.sequences[id];
    if (sequence === undefined) {
      continue;
    }
    const frames = sequence.frames.map((frame) => sequences.frames[frame]!);
    const alphas = fades(frames, framemap) ? clipAlphas(rig, frames, framemap) : null;
    let posedFrames: Float32Array[] | null = null;
    clips[name] = {
      sequence: id,
      priority: sequence.priority,
      lengths: sequence.lengths,
      get frames() {
        posedFrames ??= sequence.frames.map(vertices);
        return posedFrames;
      },
      blends: rigBlends(sequence, table, sequences, pose),
      seconds: sequence.lengths.reduce((sum, length) => sum + length, 0) * CYCLE_SECONDS,
      ...(alphas === null ? {} : { alphas }),
    };
  }
  return clips;
}

// each frame's face opacities, or null when no frame changes a face's own
function clipAlphas(
  rig: MergedRig,
  frames: readonly RigSequences["frames"][string][],
  framemap: (id: number) => RigSequences["framemaps"][string],
): Float32Array[] | null {
  const byFrame = frames.map((frame) => faceAlphas(rig.faceAlphas, rig.alphaLabels, frame, framemap(frame.framemap)));
  const changes = byFrame.some((alphas) => alphas.some((alpha, face) => alpha !== rig.faceAlphas[face]));
  return changes ? byFrame.map((alphas) => Float32Array.from(alphas, (alpha) => 1 - alpha / 255)) : null;
}
