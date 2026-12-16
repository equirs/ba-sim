import { describe, expect, it } from "vitest";
import type { ExportedRig } from "./rig-data";
import { dress, mergeRigs } from "./rig-merge";

// a one-triangle part whose vertices all carry the label, at x offset by the id
function part(id: number, label = 0): ExportedRig {
  return {
    vertices: [id, 0, 0, id, 128, 0, id, 0, 128],
    labels: [label, label, label],
    indices: [0, 1, 2],
    hsl: [id, id, id],
    priorities: [0],
  };
}

describe("rig dressing", () => {
  it("shows each slot's worn part, else its kit unless a worn item hides the slot", () => {
    const top = { slot: 4, hides: [6], rig: part(1) };
    const kits = new Map([
      [4, part(10)],
      [6, part(11)],
      [7, part(12)],
    ]);
    expect(dress([top], kits, new Map()).map((rig) => rig.hsl[0])).toEqual([1, 12]);
  });

  it("puts a held part over the worn one, and leaves an emptied hand bare", () => {
    const worn = [
      { slot: 3, hides: [], rig: part(1) },
      { slot: 5, hides: [], rig: part(2) },
    ];
    const held = new Map<number, ExportedRig | null>([
      [3, part(3)],
      [5, null],
    ]);
    expect(dress(worn, new Map(), held).map((rig) => rig.hsl[0])).toEqual([3]);
  });

  it("merges parts in order, giving a part without labels one past every label", () => {
    const merged = mergeRigs([part(1, 2), { ...part(2), labels: [-1, -1, -1] }]);
    expect(merged.model.indices).toEqual([0, 1, 2, 3, 4, 5]);
    expect(merged.target.groups.map((group) => [...group])).toEqual([[], [], [0, 1, 2], [3, 4, 5]]);
    expect(merged.model.vertices.slice(3, 6)).toEqual([1 / 128, -1, -0]);
  });
});
