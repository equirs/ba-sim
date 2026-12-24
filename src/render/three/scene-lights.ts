import { DirectionalLight, HemisphereLight, type Scene } from "three";

/** Lights the scene for the models without baked-in shading, and returns it. */
export function withLights(scene: Scene): Scene {
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-20, 40, 15);
  scene.add(new HemisphereLight(0xffffff, 0x3a3226, 1.6), sun);
  return scene;
}
