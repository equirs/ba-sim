import { Group, type Mesh } from "three";
import type { Player } from "../../../sim/player/player";
import type { CacheAnimations, CacheModelName, CacheModels } from "../models/cache-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const TICK_SECONDS = 0.6;
// the graphic's height above the caster's feet in tiles, which no log has recorded yet
const GRAPHIC_HEIGHT = 92 / 128;
const SPELL_MODELS = { "low-alch": "lowAlch", "high-alch": "highAlch" } as const satisfies Record<
  string,
  CacheModelName
>;

type AlchKind = keyof typeof SPELL_MODELS;

/** Draws the alchemy graphic on each player who just cast it, for as long as its animation lasts. */
export class AlchGraphics {
  readonly group = new Group();
  private readonly pools: Partial<Record<AlchKind, Pool<Mesh>>> = {};
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    for (const kind of Object.keys(SPELL_MODELS) as AlchKind[]) {
      if (models[SPELL_MODELS[kind]] !== undefined) {
        this.pools[kind] = new Pool(this.group, () => this.create(kind));
      }
    }
  }

  /** Shows a graphic on each caster, starting from the frame's time in ticks. */
  update(casters: ReadonlyMap<Player, Mesh>, ticks: number): void {
    casters.forEach((body, player) => {
      const action = player.appearance.animation;
      if (action?.kind !== "low-alch" && action?.kind !== "high-alch") {
        return;
      }
      const clip = this.animations[SPELL_MODELS[action.kind]]?.clips.play;
      const seconds = (ticks - action.tick) * TICK_SECONDS;
      if (clip !== undefined && seconds >= 0 && seconds < clip.seconds) {
        const graphic = this.pools[action.kind]?.take();
        if (graphic !== undefined) {
          graphic.position.copy(body.position);
          graphic.position.y += GRAPHIC_HEIGHT;
          graphic.rotation.y = body.rotation.y;
          this.animators.get(graphic)?.show({ clip: "play", seconds, loop: false });
        }
      }
    });
    Object.values(this.pools).forEach((pool) => pool.finish());
  }

  private create(kind: AlchKind): Mesh {
    const name = SPELL_MODELS[kind];
    const { mesh, animator } = spotAnimMesh(this.models[name]!, this.animations[name]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
