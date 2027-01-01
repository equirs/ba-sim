import { blocksPenance } from "../arena-layout";
import type { Game } from "../game";
import { sameTile, tile, type Tile } from "../tile";

type TileCheck = (game: Game, t: Tile) => boolean;

/**
 * Returns the tiles north, south, east and west of the tile. Penance step to a random one from their target's own tile,
 * and stay put that tick if it's blocked.
 */
export function sidesOf({ x, y }: Tile): Tile[] {
  return [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
}

/**
 * Returns the tile one step toward the destination: across first, then up or down. The vertical step needs both the
 * starting column and the new column clear, so it can't cut a corner. Standing players block penance unless phased, or
 * unless `isOpen` leaves them out.
 */
export function penanceStep(game: Game, start: Tile, destination: Tile, isOpen: TileCheck = isOpenNow): Tile {
  const dx = Math.sign(destination.x - start.x);
  const dy = Math.sign(destination.y - start.y);
  let x = start.x;
  if (dx !== 0 && isOpen(game, tile(x + dx, start.y)) && game.map.canStep(start, dx, 0)) {
    x += dx;
  }
  let y = start.y;
  if (dy !== 0 && canStepVertically(game, [start, tile(x, start.y)], dy, isOpen)) {
    y += dy;
  }
  return tile(x, y);
}

function canStepVertically(game: Game, from: readonly Tile[], dy: number, isOpen: TileCheck): boolean {
  return from.every((t) => isOpen(game, tile(t.x, t.y + dy)) && game.map.canStep(t, 0, dy));
}

/** Returns whether the arena's scenery leaves the tile open to penance, whoever stands on it. */
export function isOpenWithoutPlayers(game: Game, t: Tile): boolean {
  return !blocksPenance(game.layout, t);
}

function isOpenNow(game: Game, t: Tile): boolean {
  const blocked = game.participants.some(({ player }) => !player.phased && sameTile(player.position, t));
  return !blocked && isOpenWithoutPlayers(game, t);
}
