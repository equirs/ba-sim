import { MeshBasicMaterial, type Camera, type Scene, type WebGLRenderer } from "three";
import type { ShownArena } from "./shown-arena";

const DEPTH_ONLY = new MeshBasicMaterial({ colorWrite: false });

/** Writes the depth of the arena's objects alone, so they hide the units behind them. */
export function renderObjectsDepth(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  { floors, translucent, chunkLines }: ShownArena,
): void {
  const skipped = [floors, translucent, chunkLines];
  const shown = skipped.map((part) => part.visible);
  skipped.forEach((part) => (part.visible = false));
  scene.overrideMaterial = DEPTH_ONLY;
  renderer.render(scene, camera);
  scene.overrideMaterial = null;
  skipped.forEach((part, i) => (part.visible = shown[i]!));
}
