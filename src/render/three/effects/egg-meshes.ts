import { Group, Mesh, MeshLambertMaterial, SphereGeometry } from "three";
import type { EggColor } from "../../../sim/cannon/cannon";
import type { Game } from "../../../sim/game";
import { eggPlace, flightCycles } from "../../motion/egg-flights";
import type { PlaceOf } from "../../motion/interpolate";
import { PALETTE } from "../../palette";
import { animatedMesh, type CacheAnimations, type CacheModelName, type CacheModels } from "../models/cache-models";
import { facing, toWorld } from "../coordinates";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import type { Terrain } from "../arena/terrain";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
const EGG_RADIUS = 0.18;
const COLORS: Record<EggColor, string> = { red: PALETTE.eggRed, green: PALETTE.eggGreen, blue: PALETTE.eggBlue };
// the client's projectiles for each egg (spot anims 978, 977 and 979)
const FLIGHT_MODELS = { red: "redEggFlight", green: "greenEggFlight", blue: "blueEggFlight" } as const satisfies Record<
  EggColor,
  CacheModelName
>;

/** Draws the launchers' eggs in flight from the client's projectile models, or as spheres without them. */
export class EggMeshes {
  readonly group = new Group();
  private readonly pools: Record<EggColor, Pool<Mesh>>;
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(models: CacheModels, animations: CacheAnimations) {
    const sphere = new SphereGeometry(EGG_RADIUS);
    const pool = (color: EggColor) =>
      new Pool(this.group, () => {
        const name = FLIGHT_MODELS[color];
        const model = models[name];
        if (model === undefined) {
          return new Mesh(sphere, new MeshLambertMaterial({ color: COLORS[color] }));
        }
        const { mesh, animator } = animatedMesh(model, animations[name]);
        // the client turns a projectile to its heading, then tips it to its climb
        mesh.rotation.order = "YXZ";
        if (animator !== null) {
          this.animators.set(mesh, animator);
        }
        return mesh;
      });
    this.pools = { red: pool("red"), green: pool("green"), blue: pool("blue") };
  }

  update(game: Game, progress: number, terrain: Terrain, placeOf: PlaceOf): void {
    const time = { tick: game.ticks, progress, placeOf };
    const now = (game.ticks + progress) * CYCLES_PER_TICK;
    for (const shot of game.cannon.shots) {
      const place = eggPlace(shot, time, (point) => terrain.heightAt(point));
      if (place !== null) {
        const egg = this.pools[shot.color].take();
        const { velocity } = place;
        egg.position.copy(toWorld(place, place.height));
        egg.rotation.y = facing(velocity.x, velocity.y);
        // a model faces south (+z) unturned, so a climb tips its front up with a negative turn about x
        egg.rotation.x = -Math.atan2(velocity.height, Math.hypot(velocity.x, velocity.y));
        const seconds = (now - flightCycles(shot).start) * CYCLE_SECONDS;
        this.animators.get(egg)?.show({ clip: "play", seconds, loop: true });
      }
    }
    Object.values(this.pools).forEach((pool) => pool.finish());
  }
}
