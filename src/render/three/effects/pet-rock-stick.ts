import { Group, type Mesh } from "three";
import type { Player } from "../../../sim/player/player";
import { tile, type Tile } from "../../../sim/tile";
import { projectilePlace } from "../../motion/projectile-path";
import type { Arc } from "../../motion/projectiles";
import type { Terrain } from "../arena/terrain";
import { facing, toWorld } from "../coordinates";
import type { LoadedModel } from "../models/cache-models";
import type { GearModel, LazyModels, LoadState } from "../models/lazy-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
// Fetch's stick (EmoteLogger and CombatLogger, 2026-12-15, one throw): it leaves 160 cycles into the animation, flies
// 50, then plays its landing graphic where it lands
const FLIGHT = { start: 160, cycles: 50 };
const ARC: Arc = { startHeight: 200, endHeight: 0, slope: 30, startDistance: 100 };
// the tile north of the player, as in the one logged throw; other throws may land elsewhere
const LANDING = { x: 0, y: 1 };
const FILES = { flight: "pet-rock-stick-flight", land: "pet-rock-stick-land" } as const;

/** Draws the stick a pet rock's Fetch throws, in flight and where it lands. */
export class PetRockStick {
  readonly group = new Group();
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(private readonly models: LazyModels) {}

  /** Shows each fetching player's stick at the frame's time in ticks. */
  update(bodies: ReadonlyMap<Player, Mesh>, terrain: Terrain, ticks: number): void {
    bodies.forEach((body, player) => {
      const animation = player.appearance.animation;
      if (animation?.kind === "fetch" && body.visible) {
        this.show(player.position, animation.tick * CYCLES_PER_TICK, terrain, ticks);
      }
    });
    this.pools.forEach((pool) => pool.finish());
  }

  private show(from: Tile, start: number, terrain: Terrain, ticks: number): void {
    const landing = tile(from.x + LANDING.x, from.y + LANDING.y);
    const now = ticks * CYCLES_PER_TICK;
    const startCycle = start + FLIGHT.start;
    const endCycle = startCycle + FLIGHT.cycles;
    const target = { position: landing, previousPosition: landing };
    const time = { tick: Math.floor(ticks), progress: ticks - Math.floor(ticks) };
    const place = projectilePlace({ from, target, startCycle, endCycle, arc: ARC }, time, (point) =>
      terrain.heightAt(point),
    );
    if (place !== null) {
      const { velocity } = place;
      const climb = -Math.atan2(velocity.height, Math.hypot(velocity.x, velocity.y));
      const mesh = this.take(this.models.get([FILES.flight]), (now - startCycle) * CYCLE_SECONDS, true);
      mesh?.position.copy(toWorld(place, place.height));
      mesh?.rotation.set(climb, facing(velocity.x, velocity.y), 0, "YXZ");
      return;
    }
    if (now >= endCycle) {
      this.take(this.models.get([FILES.land]), (now - endCycle) * CYCLE_SECONDS, false)?.position.copy(
        terrain.tileCenter(landing),
      );
    }
  }

  // a mesh showing the graphic at the time into its animation, or null once a one-off animation ends
  private take(loaded: LoadState<GearModel>, seconds: number, loop: boolean): Mesh | null {
    const graphic = loaded === "loading" ? null : loaded;
    const clip = graphic?.model.animations?.clips.play;
    if (graphic === null || clip === undefined || (!loop && seconds >= clip.seconds)) {
      return null;
    }
    const mesh = this.pool(graphic.key, graphic.model).take();
    this.animators.get(mesh)?.show({ clip: "play", seconds, loop });
    return mesh;
  }

  private pool(key: string, model: LoadedModel): Pool<Mesh> {
    let pool = this.pools.get(key);
    if (pool === undefined) {
      pool = new Pool(this.group, () => this.create(model));
      this.pools.set(key, pool);
    }
    return pool;
  }

  private create({ geometry, animations }: LoadedModel): Mesh {
    const { mesh, animator } = spotAnimMesh(geometry, animations);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
