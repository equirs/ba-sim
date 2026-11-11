import { type BufferGeometry, Group, type Mesh } from "three";
import { EGG_COLORS, type EggColor } from "../../sim/cannon/cannon";
import type { EggTarget } from "../../sim/cannon/egg-targets";
import type { Game } from "../../sim/game";
import { flightCycles } from "../egg-flights";
import type { CacheAnimations, CacheModelName, CacheModels } from "./cache-models";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { spotAnimMesh } from "./spray-puffs";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
// the graphics an egg plays on its target as it arrives: green's (876) from logs, and red's explosion (868) and blue's
// stun (974) by their gameval names, which logs haven't shown on an npc, so their place and timing are guesses
const HIT_MODELS = { red: "redEggHit", green: "greenEggHit", blue: "blueEggHit" } as const satisfies Record<
  EggColor,
  CacheModelName
>;

/** Draws the graphic each egg plays on its target as it reaches it. */
export class EggHits {
  readonly group = new Group();
  private readonly pools: Partial<Record<EggColor, Pool<Mesh>>> = {};
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    for (const color of EGG_COLORS) {
      const model = models[HIT_MODELS[color]];
      if (model !== undefined) {
        this.pools[color] = new Pool(this.group, () => this.create(model, color));
      }
    }
  }

  /** Shows the hits playing now on the npcs' models drawn this frame. */
  update(game: Game, progress: number, bodies: ReadonlyMap<EggTarget, Mesh>): void {
    const now = (game.ticks + progress) * CYCLES_PER_TICK;
    for (const shot of game.cannon.shots) {
      const clip = this.animations[HIT_MODELS[shot.color]]?.clips.play;
      const seconds = (now - flightCycles(shot).end) * CYCLE_SECONDS;
      const body = bodies.get(shot.target);
      const pool = this.pools[shot.color];
      if (clip !== undefined && pool !== undefined && body?.visible && seconds >= 0 && seconds < clip.seconds) {
        const hit = pool.take();
        hit.position.copy(body.position);
        hit.rotation.y = body.rotation.y;
        this.animators.get(hit)?.show({ clip: "play", seconds, loop: false });
      }
    }
    Object.values(this.pools).forEach((pool) => pool.finish());
  }

  private create(model: BufferGeometry, color: EggColor): Mesh {
    const { mesh, animator } = spotAnimMesh(model, this.animations[HIT_MODELS[color]]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
