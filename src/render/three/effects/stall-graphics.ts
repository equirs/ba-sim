import { CustomBlending, Group, type Material, type Mesh } from "three";
import { STALL_SHIELDS } from "../../../sim/items/items";
import type { Player } from "../../../sim/player/player";
import { type ActionAnimation, showsWithCape } from "../../../sim/player/appearance";
import type { AttackerLoadouts } from "../actors/attacker-loadouts";
import { animatedMesh, type LoadedModel } from "../models/cache-models";
import { prioritiesOf, sortFacesEachFrame } from "../models/face-order";
import type { GearModel, LazyModels, LoadState } from "../models/lazy-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const TICK_SECONDS = 0.6;
const CYCLES_PER_TICK = 30;
// a shield graphic's height in tiles, a common spot anim height (92 fine units) that centers the graphic on the worn
// shield's rest position. No log has it yet.
const SHIELD_GRAPHIC_HEIGHT = 92 / 128;
// the commorb's spot anim height in tiles (EmoteLogger, 2026-12-15)
const COMMORB_HEIGHT = 92 / 128;

// the group order between the arena's (0) and the players' (1 and up), for graphics the actors draw over
const UNDER_ACTORS = 0.5;

/**
 * A graphic the stall shows, from its start tick plus a delay in ticks, raised by a height in tiles. One drawn under
 * the actors is opaque, as the smoke puff is.
 */
interface Shown {
  readonly loaded: LoadState<GearModel>;
  readonly tick: number;
  readonly delay?: number;
  readonly height?: number;
  readonly under?: boolean;
}

// each emote's graphics by start cycle (EmoteLogger, 2026-11-20): the Uri transform's briefcase, its teleport, and the
// smoke puffs as it starts and ends, which are graphics objects the actors draw over, and the zombie hand. The commorb's
// orb and the pet rock's Stay and Fetch graphics start with their animations (EmoteLogger, 2026-12-15)
const EMOTE_GRAPHICS: Readonly<
  Partial<Record<ActionAnimation, readonly { file: string; cycle: number; height?: number; under?: boolean }[]>>
> = {
  uri: [
    { file: "smoke-puff", cycle: 0, under: true },
    { file: "uri-briefcase", cycle: 18 },
    { file: "uri-teleport", cycle: 330 },
    { file: "smoke-puff", cycle: 360, under: true },
  ],
  emote: [{ file: "zombie-hand", cycle: 0 }],
  scan: [{ file: "commorb-scan", cycle: 0, height: COMMORB_HEIGHT }],
  stay: [{ file: "pet-rock-stay", cycle: 0 }],
  fetch: [{ file: "pet-rock-stick", cycle: 0 }],
};

/**
 * Draws each player's emote and stall graphics for as long as each plays: a Skill Cape emote's (e.g. the smithing anvil)
 * at their feet, a shield's Wield on the shield, the Uri transform's and the zombie hand. Each faces their way, which no
 * log has checked yet.
 */
export class StallGraphics {
  readonly group = new Group();
  private readonly under = new Group();
  private readonly pools = new Map<string, Pool<Mesh>>();
  private readonly animators = new WeakMap<Mesh, Animator>();

  constructor(
    private readonly loadouts: AttackerLoadouts,
    private readonly models: LazyModels,
  ) {
    this.under.renderOrder = UNDER_ACTORS;
    this.group.add(this.under);
  }

  /** Shows each stalling player's graphics at the frame's time in ticks. */
  update(bodies: ReadonlyMap<Player, Mesh>, ticks: number): void {
    bodies.forEach((body, player) => {
      this.shownFor(player).forEach((shown) => this.show(body, shown, ticks));
    });
    this.pools.forEach((pool) => pool.finish());
  }

  private shownFor(player: Player): Shown[] {
    const { appearance, equipment } = player;
    const { animation, graphic } = appearance;
    const tick = animation?.tick ?? 0;
    const shown: Shown[] = [];
    if (animation?.kind === "skillcape" && showsWithCape(animation, equipment.get("cape")?.kind)) {
      shown.push({ loaded: this.loadouts.graphicFor(equipment), tick });
    }
    const graphics = animation === null ? [] : (EMOTE_GRAPHICS[animation.kind] ?? []);
    graphics.forEach(({ file, cycle, height = 0, under = false }) =>
      shown.push({ loaded: this.models.get([file]), tick, delay: cycle / CYCLES_PER_TICK, height, under }),
    );
    // loads a carried shield's graphic, so it shows on the Wield's tick
    STALL_SHIELDS.filter((shield) => player.inventory.count(shield) > 0).forEach((shield) =>
      this.loadouts.shieldGraphic(shield),
    );
    if (graphic !== null) {
      const loaded = this.loadouts.shieldGraphic(graphic.shield);
      shown.push({ loaded, tick: graphic.tick, height: SHIELD_GRAPHIC_HEIGHT });
    }
    return shown;
  }

  // shows the graphic while it plays
  private show(body: Mesh, { loaded, tick, delay = 0, height = 0, under = false }: Shown, ticks: number): void {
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
