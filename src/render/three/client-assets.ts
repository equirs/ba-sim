import type { Terrain } from "./arena/terrain";
import type { CacheAnimations, CacheModels, ModelLoader, RoleModels } from "./models/cache-models";
import type { ObjectNames, ObjectSizes, SceneDump } from "./models/client-dump";
import type { RigLoader } from "./models/rig/rig-loader";

/**
 * Assets from the game: cache models and their animations, and by region terrain and scenes dumped from the client.
 */
export interface ClientAssets {
  readonly models: CacheModels;
  readonly animations: CacheAnimations;
  readonly roles: RoleModels;
  /** Loads models the view only needs sometimes, e.g. an attacker's loadouts. */
  readonly loadModel: ModelLoader;
  readonly loadRig: RigLoader;
  readonly terrains: ReadonlyMap<number, Terrain>;
  readonly scenes: ReadonlyMap<number, SceneDump>;
  readonly objectSizes: ObjectSizes;
  readonly objectNames: ObjectNames;
}
