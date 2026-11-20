import { Group, type Mesh } from "three";
import { STALL_SHIELDS } from "../../sim/items";
import type { Player } from "../../sim/player";
import type { AttackerLoadouts, GearModel, LoadState } from "./attacker-loadouts";
import type { LoadedModel } from "./cache-models";
import type { Animator } from "./model-animations";
import { Pool } from "./pool";
import { spotAnimMesh } from "./spray-puffs";

const TICK_SECONDS = 0.6;
// a shield graphic's height in tiles, a common spot anim height (92 fine units) that centers the graphic on the worn
// shield's rest position. No log has it yet.
const SHIELD_GRAPHIC_HEIGHT = 92 / 128;

/**
 * Draws each stalling player's graphic for as long as it plays: a Skill Cape emote's (e.g. the smithing anvil) at their
 * feet, or a shield's Wield on the shield. It faces their way, which no log has checked yet.
 */
export class StallGraphics {
  readonly group = new Group();
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(private readonly loadouts: AttackerLoadouts) {}

  /** Shows each stalling player's graphics at the frame's time in ticks. */
  update(bodies: ReadonlyMap<Player, Mesh>, ticks: number): void {
    bodies.forEach((body, player) => {
      const { animation, graphic, equipment } = player;
      const cape = animation?.kind === "skillcape" ? this.loadouts.graphicFor(equipment) : null;
      this.show(body, cape, { tick: animation?.tick ?? 0, height: 0 }, ticks);
      // loads a carried shield's graphic, so it shows on the Wield's tick
      STALL_SHIELDS.filter((shield) => player.inventory.count(shield) > 0).forEach((shield) =>
        this.loadouts.shieldGraphic(shield),
      );
      const shield = graphic === null ? null : this.loadouts.shieldGraphic(graphic.shield);
      this.show(body, shield, { tick: graphic?.tick ?? 0, height: SHIELD_GRAPHIC_HEIGHT }, ticks);
    });
    this.pools.forEach((pool) => pool.finish());
  }

  // shows the graphic started on the tick, while it plays, raised by the height
  private show(
    body: Mesh,
    loaded: LoadState<GearModel>,
    { tick, height }: { readonly tick: number; readonly height: number },
    ticks: number,
  ): void {
    const graphic = loaded === "loading" ? null : loaded;
    const clip = graphic?.model.animations?.clips.play;
    const seconds = (ticks - tick) * TICK_SECONDS;
    if (graphic === null || clip === undefined || seconds < 0 || seconds >= clip.seconds) {
      return;
    }
    const mesh = this.pool(graphic.key, graphic.model).take();
    mesh.visible = body.visible;
    mesh.position.copy(body.position);
    mesh.position.y += height;
    mesh.rotation.y = body.rotation.y;
    this.animators.get(mesh)?.show({ clip: "play", seconds, loop: false });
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
