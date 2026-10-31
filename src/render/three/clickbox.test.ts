import { BufferGeometry, Float32BufferAttribute, Mesh, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { inClickbox, inConvexHull } from "./clickbox";

const SIZE = { width: 400, height: 400 };

const DISTANCE = 10;
const FIELD_OF_VIEW = 45;

// a camera south of the origin, looking north
function camera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
  camera.position.set(0, 0, DISTANCE);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

// the canvas x of a point on the z = 0 plane
function screenX(x: number): number {
  const halfWidth = DISTANCE * Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));
  return ((x / halfWidth + 1) / 2) * SIZE.width;
}

// triangles facing the camera, its corners at (x, y) on the z = 0 plane
function triangles(...corners: [number, number][]): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      corners.flatMap(([x, y]) => [x, y, 0]),
      3,
    ),
  );
  const mesh = new Mesh(geometry);
  mesh.updateMatrixWorld();
  return mesh;
}

describe("clickbox", () => {
  it("holds points inside the hull and on its edges", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 5, y: 5 },
    ];
    expect(inConvexHull(square, { x: 5, y: 2 })).toBe(true);
    expect(inConvexHull(square, { x: 10, y: 5 })).toBe(true);
    expect(inConvexHull(square, { x: 11, y: 5 })).toBe(false);
  });

  it("takes points on a model's faces, not just its tile", () => {
    const tall = triangles([-0.5, 0], [0.5, 0], [0, 3]);
    // the screen center, a unit above the ground
    expect(inClickbox(tall, camera(), SIZE, { x: 200, y: 200 })).toBe(true);
    expect(inClickbox(tall, camera(), SIZE, { x: 350, y: 200 })).toBe(false);
  });

  it("pads each face's bounds by a few pixels, within the model's bounding box", () => {
    // two slivers with a gap between them, under the same bounding box
    const slivers = triangles([-2, 0], [-1.9, 0], [-1.95, 1], [1.9, 0], [2, 0], [1.95, 1]);
    expect(inClickbox(slivers, camera(), SIZE, { x: 200, y: 190 })).toBe(false);
    expect(inClickbox(slivers, camera(), SIZE, { x: screenX(-1.9) + 4, y: 190 })).toBe(true);
    expect(inClickbox(slivers, camera(), SIZE, { x: screenX(-1.9) + 6, y: 190 })).toBe(false);
  });

  it("ignores models behind the camera", () => {
    const behind = triangles([-1, 0], [1, 0], [0, 1]);
    behind.position.z = 20;
    behind.updateMatrixWorld();
    expect(inClickbox(behind, camera(), SIZE, { x: 200, y: 200 })).toBe(false);
  });
});
