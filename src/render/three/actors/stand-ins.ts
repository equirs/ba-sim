import { CapsuleGeometry, Mesh, MeshLambertMaterial } from "three";

/** Returns a capsule standing on the ground at its position, for a unit without a cache model. */
export function capsule(radius: number, height: number, color: string): Mesh {
  const geometry = new CapsuleGeometry(radius, height - 2 * radius);
  geometry.translate(0, height / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color }));
}
