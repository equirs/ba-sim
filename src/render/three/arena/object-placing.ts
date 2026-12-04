import { BoxGeometry, Mesh, MeshLambertMaterial, type BufferGeometry, type Material } from "three";
import type { Tile } from "../../../sim/tile";
import { modelMesh } from "../models/cache-models";
import type { Terrain } from "./terrain";

/** Returns a cache model's mesh, or a block of the stand-in color whose geometry rises from the ground. */
export function objectMesh(model: BufferGeometry | undefined, height: number, color: string): Mesh {
  if (model !== undefined) {
    return modelMesh(model);
  }
  const geometry = new BoxGeometry(0.8, height, 0.8);
  geometry.translate(0, height / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color }));
}

/** Stands the mesh on the tile, cut off below the ground. */
export function place(mesh: Mesh, terrain: Terrain, tile: Tile): void {
  mesh.position.copy(terrain.tileCenter(tile));
  (mesh.material as Material).clippingPlanes = [terrain.undergroundClip(tile)];
}
