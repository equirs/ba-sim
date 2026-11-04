import { Mesh } from "three";
import type { Clickable } from "./clickbox";
import { footprintOf, objectPosition, placedObjectGeometry } from "./client-scene";
import type { ObjectNames, ObjectSizes, SceneDump } from "./client-dump";

/**
 * Returns a mesh for each object in the dump that the client lists in its menus, skipping those the view draws itself.
 * The meshes only serve for finding clicks, so they stay out of the scene.
 */
export function sceneClickables(
  dump: SceneDump,
  names: ObjectNames,
  sizes: ObjectSizes,
  skipObjects: ReadonlySet<number>,
): Clickable[] {
  return dump.objects.flatMap((object) => {
    const name = names.get(object.id);
    if (name === undefined || object.model === undefined || skipObjects.has(object.id)) {
      return [];
    }
    const mesh = new Mesh(placedObjectGeometry(dump, object));
    mesh.position.copy(objectPosition(object));
    mesh.updateMatrixWorld();
    const { x, y, width, height } = footprintOf(object, sizes);
    return [{ mesh, target: { kind: "object", id: object.id, name, tile: { x, y }, width, height } }];
  });
}
