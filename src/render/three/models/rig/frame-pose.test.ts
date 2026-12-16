import { describe, expect, it } from "vitest";
import { faceAlphas, posedVertices, type PoseTarget } from "./frame-pose";
import type { Framemap } from "./rig-data";

// two vertices with label 0 at x 100 and 300, and one with label 1 at the origin
const target: PoseTarget = {
  rest: Int32Array.from([100, 0, 0, 300, 0, 0, 0, 0, 0]),
  groups: [Int32Array.from([0, 1]), Int32Array.from([2])],
};
// group 0 sets the pivot at label 0's middle, 1 translates, 2 turns and 3 scales label 0, and 4 fades label 0
const framemap: Framemap = { types: [0, 1, 2, 3, 5], maps: [[0], [0], [0], [0], [0]] };

describe("frame posing", () => {
  it("translates a label's vertices", () => {
    const frame = { framemap: 0, transforms: [1, 5, -3, 2] };
    expect([...posedVertices(target, frame, framemap)]).toEqual([105, -3, 2, 305, -3, 2, 0, 0, 0]);
  });

  it("scales about the middle of the origin's labels", () => {
    const frame = { framemap: 0, transforms: [0, 0, 0, 0, 3, 256, 128, 128] };
    expect([...posedVertices(target, frame, framemap)]).toEqual([0, 0, 0, 400, 0, 0, 0, 0, 0]);
  });

  it("turns about z by eighths of the transform's byte, a quarter turn at 64", () => {
    const frame = { framemap: 0, transforms: [0, 0, 0, 0, 2, 0, 0, 64] };
    const [x1, y1, , x2, y2] = posedVertices(target, frame, framemap);
    expect([x1, y1, x2, y2]).toEqual([200, 100, 200, -100]);
  });

  it("adds 8 transparency per unit of an alpha transform on the face's label, clamped", () => {
    const frame = { framemap: 0, transforms: [4, 20, 0, 0, 4, 20, 0, 0] };
    const alphas = faceAlphas(Int32Array.from([100, 100]), Int32Array.from([0, -1]), frame, framemap);
    expect([...alphas]).toEqual([255, 100]);
  });
});
