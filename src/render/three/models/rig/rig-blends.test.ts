import { BufferGeometry, Float32BufferAttribute, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { Animator } from "../model-animations";
import { rigClips } from "./rig-clips";
import type { Framemap, RigSequences } from "./rig-data";
import { blendedFrame } from "./rig-blends";
import type { MergedRig } from "./rig-merge";

// groups 0 and 1 are the arms' origin and translation, and 2 and 3 the legs'
const framemap: Framemap = { types: [0, 1, 0, 1], maps: [[0], [0], [1], [1]] };
const LEGS = [3];
const attack = { framemap: 0, transforms: [0, 0, 0, 0, 1, 128, 0, 0, 2, 0, 0, 0, 3, 256, 0, 0] };
const walk = { framemap: 0, transforms: [1, 384, 0, 0, 2, 0, 0, 0, 3, 512, 0, 0] };

describe("sequences over movement in the rig", () => {
  it("takes the interleave's groups from the pose and the rest from the sequence, keeping both origins", () => {
    const { transforms } = blendedFrame(attack, walk, framemap, new Set(LEGS));
    expect(transforms).toEqual([0, 0, 0, 0, 1, 128, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 3, 512, 0, 0]);
  });

  // one arm vertex and one leg vertex, both at the origin
  const rig: MergedRig = {
    model: { vertices: [], indices: [], hsl: [], priorities: [] },
    target: { rest: new Int32Array(6), groups: [Int32Array.of(0), Int32Array.of(1)] },
    faceAlphas: new Int32Array(0),
    alphaLabels: new Int32Array(0),
  };
  const played = { priority: 5, rightHand: -1, leftHand: -1 };
  const sequences: RigSequences = {
    framemaps: { 0: framemap },
    frames: { 1: attack, 2: walk, 3: { framemap: 0, transforms: [] } },
    sequences: {
      10: { frames: [1], lengths: [30], interleave: LEGS, ...played },
      20: { frames: [2], lengths: [30], ...played },
      30: { frames: [3], lengths: [30], ...played },
    },
  };
  const clips = rigClips(rig, { attack: 10, walk: 20, stand: 30 }, sequences);

  // the arm's and leg's x in tiles
  function shown(clip: "walk" | "stand"): number[] {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
    const over = { clip: "attack", seconds: 0 } as const;
    new Animator(new Mesh(geometry), { indices: [0, 1], clips }).show({ clip, seconds: 0, loop: true, over });
    const position = geometry.getAttribute("position");
    return [position.getX(0), position.getX(1)];
  }

  it("walks the legs under an attack", () => {
    expect(shown("walk")).toEqual([1, 4]);
  });

  it("plays the whole attack when standing", () => {
    expect(shown("stand")).toEqual([1, 2]);
  });

  it("leaves sequences without an interleave to play alone", () => {
    expect(clips.walk!.blends).toBeUndefined();
  });
});
