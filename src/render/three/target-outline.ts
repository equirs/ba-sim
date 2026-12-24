import type { Point } from "../camera";
import type { OutlineTarget } from "../view";
import { convexHull, modelHull } from "./clickbox";
import { footprintCorners, type ShapeSources } from "./screen-shapes";

/** Returns the hull of the target's models, or a tile's corners, or null when nothing of it is drawn. */
export function targetOutline(target: OutlineTarget, sources: ShapeSources): Point[] | null {
  if (target.kind === "tile") {
    return footprintCorners({ tile: target.tile, width: 1, height: 1 }, sources);
  }
  const { camera, size } = sources;
  const meshes = sources.meshesOf(target).filter((mesh) => mesh.visible);
  const hull = convexHull(meshes.flatMap((mesh) => modelHull(mesh, camera, size)));
  return hull.length < 3 ? null : hull;
}
