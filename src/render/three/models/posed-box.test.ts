import { Box3, BufferGeometry, Float32BufferAttribute, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { posedBox } from "./posed-box";

const VERTICES = [0.1, 0.2, 0.3, 1.5, -0.4, 0.7, -0.9, 2.1, 0.6];

function model(vertices: readonly number[] = VERTICES): Mesh {
  return new Mesh(new BufferGeometry().setAttribute("position", new Float32BufferAttribute([...vertices], 3)));
}

function expectExact(mesh: Mesh): void {
  expect(posedBox(mesh)).toEqual(new Box3().setFromObject(mesh, true));
}

describe("posedBox", () => {
  it("matches the exact box of a turned and scaled model in a moved group", () => {
    const mesh = model();
    mesh.position.set(12.3, 0.5, -40.7);
    mesh.rotation.y = 1.1;
    mesh.scale.setScalar(1.3);
    const group = new Group().add(mesh);
    group.position.x = 3;
    group.updateMatrixWorld();
    expectExact(mesh);
  });

  it("follows the model as it moves and turns", () => {
    const mesh = model();
    expectExact(mesh);
    mesh.position.x = 5;
    expectExact(mesh);
    mesh.rotation.y = 0.4;
    expectExact(mesh);
  });

  it("follows a new pose and a replaced geometry", () => {
    const mesh = model();
    expectExact(mesh);
    const { position } = mesh.geometry.attributes;
    position!.setXYZ(0, 9, 9, 9);
    position!.needsUpdate = true;
    expectExact(mesh);
    mesh.geometry = model([4, 4, 4, 5, 5, 5, 6, 4, 5]).geometry;
    expectExact(mesh);
  });

  it("includes child parts, also those sharing the model's geometry elsewhere", () => {
    const mesh = model();
    mesh.add(model([0, 5, 0, 1, 6, 0, 0, 5, 1]), new Mesh(mesh.geometry));
    expectExact(mesh);
    const moved = new Mesh(mesh.geometry);
    moved.position.z = 7;
    mesh.add(moved);
    expectExact(mesh);
  });

  it("returns a box the caller may change", () => {
    const mesh = model();
    posedBox(mesh).makeEmpty();
    expectExact(mesh);
  });
});
