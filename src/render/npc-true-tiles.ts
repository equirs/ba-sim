import type { Game } from "../sim/game";
import type { Player } from "../sim/player/player";
import type { Tile } from "../sim/tile";
import { actorOpacity } from "./canvas/render-fade";
import { hidesDead } from "./entity-hider";
import { PALETTE } from "./palette";
import type { DisplayOptions } from "./view";

/** A penance NPC's true tile, in its kind's color. */
export interface NpcTrueTile {
  readonly tile: Tile;
  readonly color: string;
}

type NpcTrueTileOptions = Pick<DisplayOptions, "showOutOfRender" | "fadeOutOfRender" | "hideDeadNpcs">;

/** Returns the true tiles NPC Indicators outlines: those of the penance the view draws, faded ones included. */
export function npcTrueTiles(
  { runners, healers, combat }: Game,
  viewer: Player,
  options: NpcTrueTileOptions,
): NpcTrueTile[] {
  const opacity = actorOpacity(viewer, options);
  const of = (npcs: readonly { readonly position: Tile }[], color: string) =>
    npcs
      .filter((npc) => opacity(npc.position) > 0 && !hidesDead(npc, options.hideDeadNpcs))
      .map(({ position }) => ({ tile: position, color }));
  return [
    ...of(runners.list, PALETTE.npcTrueTile),
    ...of(healers.list, PALETTE.healerTrueTile),
    ...of(combat.fighter.list, PALETTE.fighterTrueTile),
    ...of(combat.ranger.list, PALETTE.rangerTrueTile),
  ];
}
