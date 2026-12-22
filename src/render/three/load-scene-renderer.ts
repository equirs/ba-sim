import { arenaRegion } from "../../sim/map/arenas";
import type { DisplayOptions } from "../view";
import { loadTerrains } from "./arena/terrain";
import { loadCacheModels } from "./models/cache-models";
import { dumpBrightness, loadObjectNames, loadObjectSizes, loadSceneDumps } from "./models/client-dump";
import { SceneRenderer } from "./scene-renderer";

/** Loads the game's art and returns the 3D view drawn with it. */
export async function loadSceneRenderer(canvas: HTMLCanvasElement, display: DisplayOptions): Promise<SceneRenderer> {
  const regions = [arenaRegion(1), arenaRegion(10)];
  const loadingScenes = loadSceneDumps(regions);
  // cache models take the scene's brightness, so the client's lit colors match. Every load here requests its files at
  // once, so the loading screen knows the total
  const [cacheModels, terrains, scenes, objectSizes, objectNames] = await Promise.all([
    loadCacheModels(loadingScenes.then(dumpBrightness)),
    loadTerrains(regions),
    loadingScenes,
    loadObjectSizes(),
    loadObjectNames(),
  ]);
  return new SceneRenderer(canvas, display, { ...cacheModels, terrains, scenes, objectSizes, objectNames });
}
