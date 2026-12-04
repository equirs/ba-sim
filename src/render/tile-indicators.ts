import type { Game, Role } from "../sim/game";
import type { Player } from "../sim/player/player";
import type { Tile } from "../sim/tile";
import { PALETTE } from "./palette";

const ROLE_TILE_COLORS: Record<Role, string> = {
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
    .map(({ player: teammate, role }) => ({ tile: teammate.position, color: ROLE_TILE_COLORS[role] }));
}
