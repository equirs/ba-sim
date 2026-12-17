import type { Game } from "../sim/game";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";

/** A penance NPC's true tile, in its kind's color. */
export interface NpcTrueTile {
  readonly tile: Tile;
  readonly color: string;
}

/** Returns the true tiles NPC Indicators outlines: runners, healers, fighters and rangers. */
export function npcTrueTiles({ runners, healers, combat }: Game): NpcTrueTile[] {
  const of = (npcs: readonly { readonly position: Tile }[], color: string) =>
    npcs.map(({ position }) => ({ tile: position, color }));
  return [
    ...of(runners.list, PALETTE.npcTrueTile),
    ...of(healers.list, PALETTE.healerTrueTile),
    ...of(combat.fighter.list, PALETTE.fighterTrueTile),
    ...of(combat.ranger.list, PALETTE.rangerTrueTile),
  ];
}
