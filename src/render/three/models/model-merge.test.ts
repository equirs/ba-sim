import { describe, expect, it } from "vitest";
import { mergeParts, type ExportedPart } from "./model-merge";

// a body of one face and two textures, with a stand and an attack
const body: ExportedPart = {
  model: {
    vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 2],
    hsl: [1, 2, 3],
    priorities: [3],
    textures: [34, 59],
    layers: [1, 1, 1],
    uvs: [0, 0, 1, 0, 0, 1],
  },
  animations: {
    stand: { sequence: 808, lengths: [5], frames: [[0, 0, 0, 1, 0, 0, 0, 1, 0]] },
    attack: { sequence: 426, lengths: [5], frames: [[9, 9, 9, 9, 9, 9, 9, 9, 9]] },
  },
};

// a cape of one translucent face drawing texture 59, whose clips the export names by sequence
const cape: ExportedPart = {
  model: {
    vertices: [0, 0, 1, 1, 0, 1, 0, 1, 1],
    indices: [2, 1, 0],
    hsl: [4, 5, 6],
    alphas: [0.5, 0.5, 0.5],
    priorities: [5],
    textures: [59],
    layers: [0, 0, 0],
    uvs: [0, 0, 0, 1, 1, 0],
  },
  animations: { ["808" as "stand"]: { sequence: 808, lengths: [5], frames: [[2, 2, 2, 2, 2, 2, 2, 2, 2]] } },
};

describe("model merge", () => {
  it("joins the parts' faces, offsetting each part's vertices and texture layers", () => {
    const { model } = mergeParts([body, cape]);
    expect(model.indices).toEqual([0, 1, 2, 5, 4, 3]);
    expect(model.hsl).toEqual([1, 2, 3, 4, 5, 6]);
    expect(model.alphas).toEqual([1, 1, 1, 0.5, 0.5, 0.5]);
    expect(model.priorities).toEqual([3, 5]);
    expect(model.textures).toEqual([34, 59]);
    expect(model.layers).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("keeps the first part's clips that every part has, by sequence", () => {
    const { animations } = mergeParts([body, cape]);
    expect(Object.keys(animations ?? {})).toEqual(["stand"]);
    expect(animations?.stand?.frames).toEqual([[0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 2, 2, 2, 2, 2, 2, 2, 2]]);
  });
});
