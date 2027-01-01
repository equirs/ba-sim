import { CustomBlending, Group, type Material, type Mesh } from "three";
import { animatedMesh, type LoadedModel } from "../models/cache-models";
import { prioritiesOf, sortFacesEachFrame } from "../models/face-order";
import type { GearModel, LoadState } from "../models/lazy-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const TICK_SECONDS = 0.6;

// the group order between the arena's (0) and the players' (1 and up), for graphics the actors draw over
const UNDER_ACTORS = 0.5;

/**
 * A graphic that shows on an actor, from its start tick plus a delay in ticks, raised by a height in tiles. One drawn
 * under the actors is opaque, as the smoke puff is.
 */
export interface ActorGraphic {
  readonly loaded: LoadState<GearModel>;
  readonly tick: number;
  readonly delay?: number;
  readonly height?: number;
  readonly under?: boolean;
}

/** Draws graphics on actors' models for as long as each plays. Each faces the actor's way. */
export class ActorGraphics {
  readonly group = new Group();
  private readonly under = new Group();
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor() {
    this.under.renderOrder = UNDER_ACTORS;
    this.group.add(this.under);
  }

  /** Shows the graphic on the body if it plays at the time in ticks. */
  show(body: Mesh, { loaded, tick, delay = 0, height = 0, under = false }: ActorGraphic, ticks: number): void {
    const graphic = loaded === "loading" ? null : loaded;
    const clip = graphic?.model.animations?.clips.play;
    const seconds = (ticks - tick - delay) * TICK_SECONDS;
    if (graphic === null || clip === undefined || seconds < 0 || seconds >= clip.seconds) {
      return;
    }
    const mesh = this.pool(graphic.key, graphic.model, under).take();
    mesh.visible = body.visible;
    mesh.position.copy(body.position);
    mesh.position.y += height;
    mesh.rotation.y = body.rotation.y;
    this.animators.get(mesh)?.show({ clip: "play", seconds, loop: false });
  }

  /** Hides the graphics that no longer show this frame. */
  finish(): void {
    this.pools.forEach((pool) => pool.finish());
  }

  private pool(key: string, model: LoadedModel, under: boolean): Pool<Mesh> {
    let pool = this.pools.get(key);
    if (pool === undefined) {
      pool = new Pool(under ? this.under : this.group, () => this.create(model, under));
      this.pools.set(key, pool);
    }
    return pool;
  }

  private create({ geometry, animations }: LoadedModel, under: boolean): Mesh {
    const { mesh, animator } = under ? animatedMesh(geometry, animations) : spotAnimMesh(geometry, animations);
    if (under) {
      // blends in the opaque pass, which three draws before the translucent one, so the actors draw over it
      (mesh.material as Material).blending = CustomBlending;
    }
    // the client sorts every model's faces, so a closed briefcase hides its inside. No depth copy, so each of the light's
    // translucent layers blends as in the client
    if (prioritiesOf(geometry) !== undefined) {
      sortFacesEachFrame(mesh);
    }
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}
