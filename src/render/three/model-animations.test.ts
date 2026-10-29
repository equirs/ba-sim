import { describe, expect, it } from "vitest";
import { frameAt, toClips } from "./model-animations";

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
