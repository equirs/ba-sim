import type { Mesh } from "three";
import { STALL_SHIELDS } from "../../../sim/items/items";
import type { Player } from "../../../sim/player/player";
import { type ActionAnimation, showsWithCape } from "../../../sim/player/appearance";
import type { PlayerLoadouts } from "../actors/player-loadouts";
import type { LazyModels } from "../models/lazy-models";
import { ActorGraphics, type ActorGraphic } from "./actor-graphics";

const CYCLES_PER_TICK = 30;
// a shield graphic's height in tiles, a common spot anim height (92 fine units) that centers the graphic on the worn
// shield's rest position. It's a stand-in.
const SHIELD_GRAPHIC_HEIGHT = 92 / 128;
// the commorb's spot anim height in tiles
const COMMORB_HEIGHT = 92 / 128;
const DIVINE_POTION = "divine-potion";

// each emote's graphics by start cycle: the Uri transform's briefcase, its teleport, and the smoke puffs as it starts
// and ends, which are graphics objects the actors draw over, and the zombie hand. The commorb's orb and the pet rock's
// Stay and Fetch graphics start with their animations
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

/** Draws each player's emote, stall and potion graphics, e.g. a skillcape emote's anvil at their feet. */
export class StallGraphics {
  private readonly graphics = new ActorGraphics();
  readonly group = this.graphics.group;

  constructor(
    private readonly loadouts: PlayerLoadouts,
    private readonly models: LazyModels,
  ) {
    // so the first potion's shows
    models.get([DIVINE_POTION]);
  }

  /** Shows each player's graphics at the frame's time in ticks. */
  update(bodies: ReadonlyMap<Player, Mesh>, ticks: number): void {
    bodies.forEach((body, player) => {
      this.shownFor(player).forEach((shown) => this.graphics.show(body, shown, ticks));
    });
    this.graphics.finish();
  }

  private shownFor(player: Player): ActorGraphic[] {
    const { appearance, equipment } = player;
    const { animation, graphic } = appearance;
    const tick = animation?.tick ?? 0;
    const shown: ActorGraphic[] = [];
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
    if (graphic?.kind === "divine-potion") {
      shown.push({ loaded: this.models.get([DIVINE_POTION]), tick: graphic.tick });
    } else if (graphic !== null) {
      const loaded = this.loadouts.shieldGraphic(graphic.kind);
      shown.push({ loaded, tick: graphic.tick, height: SHIELD_GRAPHIC_HEIGHT });
    }
    return shown;
  }
}
