import { blocksPenance } from "../arena-layout";
import type { Game } from "../game";
import type { Rng } from "../rng";
import { sameTile, tile, type Tile } from "../tile";

/**
 * Returns a random tile north, south, east or west of the tile, which penance step to from their target's own tile. It
 * can be blocked, and they stay put that tick if so.
 */
export function randomSide(rng: Rng, { x, y }: Tile): Tile {
  const sides = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
  return sides[rng.nextInt(sides.length)]!;
}

/**
 * Returns the tile one step toward the destination: across first, then up or down. The vertical step needs both the
 * starting column and the new column clear, so it can't cut a corner. Standing players block penance unless phased.
 */
export function penanceStep(game: Game, start: Tile, destination: Tile): Tile {
  const dx = Math.sign(destination.x - start.x);
  const dy = Math.sign(destination.y - start.y);
  let x = start.x;
  if (dx !== 0 && isOpen(game, tile(x + dx, start.y)) && game.map.canStep(start, dx, 0)) {
    x += dx;
  }
  let y = start.y;
  if (dy !== 0 && canStepVertically(game, [start, tile(x, start.y)], dy)) {
    y += dy;
  }
  return tile(x, y);
}

function canStepVertically(game: Game, from: readonly Tile[], dy: number): boolean {
  return from.every((t) => isOpen(game, tile(t.x, t.y + dy)) && game.map.canStep(t, 0, dy));
}

function isOpen(game: Game, t: Tile): boolean {
  const blocked = game.participants.some(({ player }) => !player.phased && sameTile(player.position, t));
  return !blocked && !blocksPenance(game.layout, t);
}
