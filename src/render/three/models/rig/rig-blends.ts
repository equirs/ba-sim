import type { Blend, Clip, ClipName } from "../model-animations";
import type { ClipTable, Frame, Framemap, RigSequences, Sequence } from "./rig-data";

const ORIGIN = 0;
const MOVEMENT = ["walk", "walk-back", "walk-left", "walk-right", "turn", "run"] as const satisfies readonly ClipName[];

/**
 * Returns the frame the client shows for a sequence played over a movement pose: the pose's transforms of the groups
 * in the interleave (e.g. the legs), and the sequence's of the rest. Both keep their origins, which set the pivots.
 */
export function blendedFrame(
  sequence: Frame,
  pose: Frame,
  { types }: Framemap,
  interleave: ReadonlySet<number>,
): Frame {
  const pick = ({ transforms }: Frame, fromPose: boolean) =>
    transforms.filter((_, i) => {
      const group = transforms[i - (i % 4)]!;
      return types[group] === ORIGIN || interleave.has(group) === fromPose;
    });
  return { framemap: sequence.framemap, transforms: [...pick(sequence, false), ...pick(pose, true)] };
}

/**
 * Returns the sequence's blends over the table's movement clips, or undefined when it doesn't play over movement. The
 * client plays it alone over the standing pose.
 */
export function rigBlends(
  sequence: Sequence,
  table: ClipTable,
  { sequences, frames, framemaps }: RigSequences,
  posed: (frame: Frame) => Float32Array,
): Clip["blends"] {
  if (sequence.interleave === undefined) {
    return undefined;
  }
  const interleave = new Set(sequence.interleave);
  const over = (pose: Sequence): Blend => {
    const shown = new Map<string, Float32Array>();
    return (frame, poseFrame) => {
      const key = `${frame}/${poseFrame}`;
      let vertices = shown.get(key);
      if (vertices === undefined) {
        const played = frames[sequence.frames[frame]!]!;
        const moving = frames[pose.frames[poseFrame]!]!;
        vertices = posed(blendedFrame(played, moving, framemaps[played.framemap]!, interleave));
        shown.set(key, vertices);
      }
      return vertices;
    };
  };
  const moves = MOVEMENT.flatMap((name) => {
    const pose = sequences[table[name] ?? -1];
    return pose === undefined ? [] : [[name, over(pose)] as const];
  });
  return Object.fromEntries(moves);
}
