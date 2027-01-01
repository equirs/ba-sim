import { type BufferGeometry, Group, type Mesh, type MeshLambertMaterial } from "three";
import type { Game } from "../../../sim/game";
import type { Healer } from "../../../sim/penance/healers/healer";
import { latestGraphicOn } from "../../motion/npc-graphics";
import {
  animatedMesh,
  type AnimatedMesh,
  type CacheAnimations,
  type CacheModelName,
  type CacheModels,
} from "../models/cache-models";
import type { Animator, ModelAnimations } from "../models/model-animations";
import { Pool } from "../pool";

const TICK_SECONDS = 0.6;
// the client's graphics for a spray on a player (863) and on a runner (864), which differ in color
const PUFF_MODELS = { player: "sprayPlayer", runner: "sprayRunner" } as const satisfies Record<string, CacheModelName>;

type PuffKind = keyof typeof PUFF_MODELS;

/** Draws the green puff a penance healer gives off when it sprays, for as long as its animation lasts. */
export class SprayPuffs {
  readonly group = new Group();
  private readonly pools: Record<PuffKind, Pool<Mesh>> | null;
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    const { sprayPlayer, sprayRunner } = models;
    this.pools =
      sprayPlayer === undefined || sprayRunner === undefined
        ? null
        : {
            player: new Pool(this.group, () => this.create("sprayPlayer", models)),
            runner: new Pool(this.group, () => this.create("sprayRunner", models)),
          };
  }

  /** Shows a puff on each healer's model that sprayed recently. */
  update(game: Game, progress: number, bodies: ReadonlyMap<Healer, Mesh>): void {
    if (this.pools === null) {
      return;
    }
    const now = (game.ticks + progress) * TICK_SECONDS;
    bodies.forEach((body, healer) => {
      const { sprayedOn, lastSprayed } = healer;
      const clip = lastSprayed === null ? undefined : this.animations[PUFF_MODELS[lastSprayed]]?.clips.play;
      const showing = sprayedOn !== null && latestGraphicOn(healer, game.cannon.shots) === sprayedOn;
      const seconds = showing ? now - sprayedOn * TICK_SECONDS : null;
      if (clip !== undefined && seconds !== null && seconds >= 0 && seconds < clip.seconds) {
        const puff = this.pools![lastSprayed!].take();
        puff.position.copy(body.position);
        puff.rotation.y = body.rotation.y;
        this.animators.get(puff)?.show({ clip: "play", seconds, loop: false });
      }
    });
    this.pools.player.finish();
    this.pools.runner.finish();
  }

  private create(name: CacheModelName, models: CacheModels): Mesh {
    const { mesh, animator } = spotAnimMesh(models[name]!, this.animations[name]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}

/** Returns a blended mesh for a graphic played on an actor. */
export function spotAnimMesh(model: BufferGeometry, animations: ModelAnimations | undefined): AnimatedMesh {
  const animated = animatedMesh(model, animations);
  const material = animated.mesh.material as MeshLambertMaterial;
  material.transparent = true;
  material.depthWrite = false;
  return animated;
}
