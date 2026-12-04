import { CombatNpc } from "../sim/penance/combat-npcs/combat-npc";
import type { Game } from "../sim/game";
import type { Healer } from "../sim/penance/healers/healer";
import { drawnNpcs } from "./npc-stacks";
import type { Player } from "../sim/player/player";
import type { Runner } from "../sim/penance/runners/runner";
import { sameTile } from "../sim/tile";
import { npcTargets } from "./click-targets";
import { hidesDead } from "./entity-hider";
import { actorOpacity, type ActorOpacity, type RenderRangeOptions } from "./canvas/render-fade";
import type { ClickTarget, DisplayOptions } from "./view";

/** Whether Entity Hider hides dying npcs, and how actors beyond the viewer's render distance show. */
type StackOptions = Partial<Pick<DisplayOptions, "hideDeadNpcs"> & RenderRangeOptions>;

/** A player or NPC, which can stand in a stack. */
export type StackedActor = Player | Runner | Healer | CombatNpc;

/**
 * The actors a viewer's client draws, and the menu lines a click on each lists. The client adds the viewer to its scene
 * first, then the other players, then the NPCs in its list. Of the actors standing still on a tile, it draws only the
 * first added, and a click on it also lists the others (client `ou`, `kn.cu`, `om` and `aw` menus). Fighters and rangers
 * go after the runners and healers, which only approximates the client's list. An NPC Entity Hider hides isn't added,
 * so it leaves its tile to the next one, as RuneLite's draw hook clears the tile for it. Nor is an actor beyond the
 * viewer's render distance, unless the sim shows those.
 */
export class ActorStacks {
  readonly drawn: ReadonlySet<StackedActor>;
  private readonly players: readonly Player[];
  private readonly npcs: readonly (Runner | Healer | CombatNpc)[];
  private readonly opacityAt: ActorOpacity;

  constructor(
    private readonly game: Game,
    viewer: Player,
    { hideDeadNpcs = false, showOutOfRender = true, fadeOutOfRender = false }: StackOptions = {},
  ) {
    this.opacityAt = actorOpacity(viewer, { showOutOfRender, fadeOutOfRender });
    const shown = (actor: StackedActor) => this.opacity(actor) > 0;
    const others = game.participants.map(({ player }) => player).filter((player) => player !== viewer);
    this.players = [viewer, ...others.filter(shown)];
    this.npcs = [...game.npcOrder(viewer), ...game.combat.fighter.list, ...game.combat.ranger.list].filter(
      (npc) => !hidesDead(npc, hideDeadNpcs) && shown(npc),
    );
    this.drawn = new Set(drawnNpcs<StackedActor>([...this.players, ...this.npcs]));
  }

  /** Returns how opaque the view draws the actor, 0 when the viewer's client wouldn't and the sim hides it. */
  opacity(actor: StackedActor): number {
    return this.opacityAt(actor.position);
  }

  /**
   * Returns the menu lines for a drawn actor, top first: itself, then the hidden players and NPCs on its tile, each
   * from the last added. A hidden actor lists nothing.
   */
  lines(actor: StackedActor): ClickTarget[] {
    if (!this.drawn.has(actor)) {
      return [];
    }
    const still = (other: StackedActor) => sameTile(other.position, other.previousPosition);
    const under = (other: StackedActor) =>
      other !== actor && still(actor) && still(other) && sameTile(other.position, actor.position);
    const players = this.players.filter(under).reverse();
    const npcs = this.npcs.filter(under).reverse();
    return [actor, ...players, ...npcs].flatMap((one) => this.targetOf(one));
  }

  private targetOf(actor: StackedActor): ClickTarget[] {
    if (actor instanceof CombatNpc) {
      return actor.dying ? [] : [{ kind: actor.kind, id: actor.id }];
    }
    const index = this.game.participants.findIndex(({ player }) => player === actor);
    return index >= 0 ? [{ kind: "player", index }] : npcTargets([actor as Runner | Healer]);
  }
}
