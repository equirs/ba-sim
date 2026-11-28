import type { Mesh } from "three";

/** Sets a mesh's opacity, blending it while below 1. Pooled npc meshes each own their materials. */
export function setOpacity(mesh: Mesh, opacity: number): void {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const transparent = opacity < 1;
  for (const material of materials) {
    if (material.transparent !== transparent) {
      material.transparent = transparent;
      material.needsUpdate = true;
    }
    material.opacity = opacity;
  }
}
