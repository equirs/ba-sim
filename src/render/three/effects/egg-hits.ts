import { type BufferGeometry, Group, type Mesh } from "three";
import { EGG_COLORS, type EggColor } from "../../../sim/cannon/cannon";
import type { EggTarget } from "../../../sim/cannon/egg-targets";
import type { Game } from "../../../sim/game";
import { flightCycles } from "../../motion/egg-flights";
import type { CacheAnimations, CacheModelName, CacheModels } from "../models/cache-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
const FINE = 128;
// the graphics an egg plays on its target as its flight ends: green's (876) and blue's smoke (974) from logs, and
// red's explosion (868) by its gameval name, which logs only show on players whose picked-up egg explodes
const HIT_MODELS = { red: "redEggHit", green: "greenEggHit", blue: "blueEggHit" } as const satisfies Record<
  EggColor,
  CacheModelName
>;
// spot anim heights in tiles: 876 and 974 logged at 60; red's and the birds' (981) are stand-ins
const HIT_HEIGHTS: Record<EggColor, number> = { red: 0, green: 60 / FINE, blue: 60 / FINE };
const BIRDS_HEIGHT = 100 / FINE;

/** Draws the graphic each egg plays on its target as it reaches it, and the birds over each stunned npc. */
export class EggHits {
  readonly group = new Group();
  private readonly pools: Partial<Record<EggColor, Pool<Mesh>>> = {};
  private readonly birds: Pool<Mesh> | undefined;
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    for (const color of EGG_COLORS) {
      const model = models[HIT_MODELS[color]];
      if (model !== undefined) {
        this.pools[color] = new Pool(this.group, () => this.create(model, HIT_MODELS[color]));
      }
    }
    const { stunBirds } = models;
    this.birds = stunBirds === undefined ? undefined : new Pool(this.group, () => this.create(stunBirds, "stunBirds"));
  }

  /** Shows the graphics playing now on the npcs' models drawn this frame. */
  update(game: Game, progress: number, bodies: ReadonlyMap<EggTarget, Mesh>): void {
    const now = (game.ticks + progress) * CYCLES_PER_TICK;
    for (const shot of game.cannon.shots) {
      const pool = this.pools[shot.color];
      const hit =
        pool && this.show(pool, HIT_MODELS[shot.color], bodies.get(shot.target), now - flightCycles(shot).end);
      hit?.position.setY(hit.position.y + HIT_HEIGHTS[shot.color]);
    }
    if (this.birds !== undefined) {
      for (const [npc, body] of bodies) {
        const birds =
          npc.stun.landedOn < 0
            ? null
            : this.show(this.birds, "stunBirds", body, now - npc.stun.landedOn * CYCLES_PER_TICK);
        birds?.position.setY(birds.position.y + BIRDS_HEIGHT);
      }
      this.birds.finish();
    }
    Object.values(this.pools).forEach((pool) => pool.finish());
  }

  // takes a mesh playing the model's clip `cycles` in on the body, or returns null outside the clip
  private show(pool: Pool<Mesh>, name: CacheModelName, body: Mesh | undefined, cycles: number): Mesh | null {
    const clip = this.animations[name]?.clips.play;
    const seconds = cycles * CYCLE_SECONDS;
    if (clip === undefined || !body?.visible || seconds < 0 || seconds >= clip.seconds) {
      return null;
    }
    const mesh = pool.take();
    mesh.position.copy(body.position);
    mesh.rotation.y = body.rotation.y;
    this.animators.get(mesh)?.show({ clip: "play", seconds, loop: false });
    return mesh;
  }

  private create(model: BufferGeometry, name: CacheModelName): Mesh {
    const { mesh, animator } = spotAnimMesh(model, this.animations[name]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
