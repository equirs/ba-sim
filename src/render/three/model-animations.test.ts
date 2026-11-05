import { BufferGeometry, Float32BufferAttribute, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { Animator, frameAt, toClips, type Pose } from "./model-animations";

// three frames held 2, 1 and 3 client cycles of 20ms
const clip = toClips({ walk: { lengths: [2, 1, 3], frames: [[0], [1], [2]] } }).walk!;

describe("model animations", () => {
  it("holds each frame for its length in client cycles", () => {
    expect(clip.seconds).toBeCloseTo(0.12);
    expect([0, 0.039, 0.041, 0.061, 0.119].map((seconds) => frameAt(clip, seconds, false))).toEqual([0, 0, 1, 2, 2]);
  });

  it("wraps a looping clip and holds the last frame of one that doesn't loop", () => {
    expect(frameAt(clip, 0.13, true)).toBe(0);
    expect(frameAt(clip, 5, false)).toBe(2);
  });
});

describe("Animator with a sequence over movement", () => {
  // two sequence frames over the walk's two frames, each vertex value naming its pair
  const animations = {
    indices: [0],
    clips: toClips({
      walk: {
        lengths: [10, 10],
        frames: [
          [100, 0, 0],
          [101, 0, 0],
        ],
      },
      stand: { lengths: [10], frames: [[200, 0, 0]] },
      "low-alch": {
        lengths: [10, 10],
        frames: [],
        blends: {
          walk: [
            [
              [0, 0, 0],
              [1, 0, 0],
            ],
            [
              [10, 0, 0],
              [11, 0, 0],
            ],
          ],
          stand: [[[20, 0, 0]], [[21, 0, 0]]],
        },
      },
    }),
  };

  function shownX(pose: Pose): number {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(3), 3));
    new Animator(new Mesh(geometry), animations).show(pose);
    return geometry.getAttribute("position").getX(0);
  }

  it("picks the frame of both clips", () => {
    expect(shownX({ clip: "walk", seconds: 0, loop: true, over: { clip: "low-alch", seconds: 0 } })).toBe(0);
    expect(shownX({ clip: "walk", seconds: 0.2, loop: true, over: { clip: "low-alch", seconds: 0 } })).toBe(1);
    expect(shownX({ clip: "walk", seconds: 0.2, loop: true, over: { clip: "low-alch", seconds: 0.2 } })).toBe(11);
  });

  it("shows sidesteps with the walk's frames, and turning with the standing ones", () => {
    expect(shownX({ clip: "walk-left", seconds: 0, loop: true, over: { clip: "low-alch", seconds: 0 } })).toBe(0);
    expect(shownX({ clip: "turn", seconds: 0, loop: true, over: { clip: "low-alch", seconds: 0.2 } })).toBe(21);
  });

  it("shows the plain clip without a sequence", () => {
    expect(shownX({ clip: "walk", seconds: 0.2, loop: true })).toBe(101);
  });
});
