import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import type { Game } from "../../../sim/game";
import { projectilesOf, type ProjectileGraphic } from "../../motion/projectiles";
import type { PlaceOf } from "../../motion/interpolate";
import { PALETTE } from "../../palette";
import { projectilePlace } from "../../motion/projectile-path";
import { type CacheAnimations, type CacheModelName, type CacheModels } from "../models/cache-models";
import { facing, toWorld } from "../coordinates";
import { sortFacesEachFrame } from "../models/face-order";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";
import type { Terrain } from "../arena/terrain";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
// a stand-in arrow's size in tiles, long along its flight
const STAND_IN = { width: 0.04, length: 0.4 };
const MODELS: Readonly<Record<ProjectileGraphic, CacheModelName>> = {
  "bullet-arrow": "bulletArrowFlight",
  "field-arrow": "fieldArrowFlight",
  "blunt-arrow": "bluntArrowFlight",
  "barbed-arrow": "barbedArrowFlight",
  venator: "venatorFlight",
  "venator-bounce": "venatorBounceFlight",
  "msb-spec": "msbSpecFlight",
  dart: "dartFlight",
  "ranger-arrow": "rangerArrowFlight",
};

/** Draws the attacks' projectiles from the client's models, or as thin boxes without them. */
export class ProjectileMeshes {
  readonly group = new Group();
  private readonly pools = new Map<ProjectileGraphic, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {}

  update(game: Game, progress: number, terrain: Terrain, placeOf: PlaceOf): void {
    const time = { tick: game.ticks, progress, placeOf };
    const now = (game.ticks + progress) * CYCLES_PER_TICK;
    for (const projectile of game.shots.flatMap(projectilesOf)) {
      const place = projectilePlace(projectile, time, (point) => terrain.heightAt(point));
      if (place === null) {
        continue;
      }
      const mesh = this.pool(projectile.graphic).take();
      const { velocity } = place;
      mesh.position.copy(toWorld(place, place.height));
      mesh.rotation.y = facing(velocity.x, velocity.y);
      // a model faces south (+z) unturned, so a climb tips its front up with a negative turn about x
      mesh.rotation.x = -Math.atan2(velocity.height, Math.hypot(velocity.x, velocity.y));
      const seconds = (now - projectile.startCycle) * CYCLE_SECONDS;
      this.animators.get(mesh)?.show({ clip: "play", seconds, loop: true });
    }
    this.pools.forEach((pool) => pool.finish());
  }

  private pool(graphic: ProjectileGraphic): Pool<Mesh> {
    let pool = this.pools.get(graphic);
    if (pool === undefined) {
      pool = new Pool(this.group, () => this.create(graphic));
      this.pools.set(graphic, pool);
    }
    return pool;
  }

  private create(graphic: ProjectileGraphic): Mesh {
    const name = MODELS[graphic];
    const model = this.models[name];
    if (model === undefined) {
      const box = new BoxGeometry(STAND_IN.width, STAND_IN.width, STAND_IN.length);
      const mesh = new Mesh(box, new MeshLambertMaterial({ color: PALETTE.projectile }));
      mesh.rotation.order = "YXZ";
      return mesh;
    }
    const { mesh, animator } = spotAnimMesh(model, this.animations[name]);
    sortFacesEachFrame(mesh);
    // the client turns a projectile to its heading, then tips it to its climb
    mesh.rotation.order = "YXZ";
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
