import type { Game, Role } from "../sim/game";
import type { Player } from "../sim/player/player";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";

/** Each role's color, as its icon on the players' models. */
export const ROLE_COLORS: Readonly<Record<Role, string>> = {
  attacker: PALETTE.attackerTile,
  defender: PALETTE.defenderTile,
  healer: PALETTE.healerTile,
  collector: PALETTE.collectorTile,
};

/** A teammate's true tile, in their role's color. */
export interface TeammateTile {
  readonly tile: Tile;
  readonly color: string;
}

/** Returns the true tiles of the player's teammates. */
export function teammateTiles(game: Game, player: Player): TeammateTile[] {
  return game.participants
    .filter((participant) => participant.player !== player)
    .map(({ player: teammate, role }) => ({ tile: teammate.position, color: ROLE_COLORS[role] }));
}
