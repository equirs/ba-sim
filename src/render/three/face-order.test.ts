import { BufferGeometry, Float32BufferAttribute, Matrix4 } from "three";
import { describe, expect, it } from "vitest";
import { orderFaces } from "./face-order";

// a face facing a camera at the origin that looks down -z, at the depth in tiles, or facing away
function face(depth: number, front = true): number[] {
  const corners = [0, 0, -depth, 1, 0, -depth, 0, 1, -depth];
  return front ? corners : [...corners.slice(3, 6), ...corners.slice(0, 3), ...corners.slice(6)];
}

function drawOrder(faces: number[][], priorities?: number[]): { drawn: number[]; all: number[] } {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(faces.flat(), 3));
  if (priorities !== undefined) {
    geometry.userData.priorities = Uint8Array.from(priorities);
  }
  orderFaces(geometry, new Matrix4());
  const index = Array.from(geometry.getIndex()!.array)
    .filter((_, i) => i % 3 === 0)
    .map((corner) => corner / 3);
  return { drawn: index.slice(0, geometry.drawRange.count / 3), all: index };
}

describe("face order", () => {
  it("draws front faces far to near, then lists back faces past the draw range", () => {
    expect(drawOrder([face(1), face(3), face(2, false), face(2)])).toEqual({ drawn: [1, 3, 0], all: [1, 3, 0, 2] });
  });

  it("draws a higher priority over a lower one whatever their distances", () => {
    expect(drawOrder([face(1), face(3)], [0, 5]).drawn).toEqual([0, 1]);
  });

  it("puts dynamic faces before priority 0 when farther than the mean of priorities 1 and 2", () => {
    const faces = [face(1), face(2), face(5), face(1.5)];
    expect(drawOrder(faces, [0, 1, 10, 10]).drawn).toEqual([2, 0, 1, 3]);
  });
});
