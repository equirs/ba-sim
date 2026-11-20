import { Group, type Mesh } from "three";
import type { Player } from "../../sim/player";
import type { AttackerLoadouts } from "./attacker-loadouts";
import type { LoadedModel } from "./cache-models";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { spotAnimMesh } from "./spray-puffs";

const TICK_SECONDS = 0.6;

/**
 * Draws each emoting player's Skill Cape emote graphic (e.g. the smithing anvil) for as long as it plays. It sits at
 * the player's feet and faces their way, which no log has checked yet.
 */
export class CapeGraphics {
  readonly group = new Group();
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(private readonly loadouts: AttackerLoadouts) {}

  /** Shows each emoting player's graphic at the frame's time in ticks. */
  update(bodies: ReadonlyMap<Player, Mesh>, ticks: number): void {
    bodies.forEach((body, player) => {
      const action = player.animation;
      const loaded = action?.kind === "skillcape" ? this.loadouts.graphicFor(player.equipment) : null;
      const graphic = loaded === "loading" ? null : loaded;
      const clip = graphic?.model.animations?.clips.play;
      const seconds = action === null ? 0 : (ticks - action.tick) * TICK_SECONDS;
      if (graphic === null || clip === undefined || seconds < 0 || seconds >= clip.seconds) {
        return;
      }
      const mesh = this.pool(graphic.key, graphic.model).take();
      mesh.visible = body.visible;
      mesh.position.copy(body.position);
      mesh.rotation.y = body.rotation.y;
      this.animators.get(mesh)?.show({ clip: "play", seconds, loop: false });
    });
    this.pools.forEach((pool) => pool.finish());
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
