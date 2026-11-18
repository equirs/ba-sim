import type { HealerView, PlayerApi, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";

// a running player covers 2 tiles a tick
const RUN_REACH = 2;

// the healer's step toward its destination, as penance step: across first, then up or down with both columns clear.
// Players block it. Walls between tiles aren't known to scripts, so it can step where a wall stops it
function stepPast(p: PlayerApi, at: Tile, destination: Tile, standing: readonly Tile[]): Tile {
  const open = (t: Tile) => p.game.isWalkable(t) && !standing.some((s) => sameTile(s, t));
  const dx = Math.sign(destination.x - at.x);
  const dy = Math.sign(destination.y - at.y);
  const x = dx !== 0 && open(tile(at.x + dx, at.y)) ? at.x + dx : at.x;
  const y = dy !== 0 && [tile(at.x, at.y + dy), tile(x, at.y + dy)].every(open) ? at.y + dy : at.y;
  return tile(x, y);
}

// the tiles a run of up to 2 steps reaches, with the first step clear of other players so the run never phases through
function reachable(p: PlayerApi, others: readonly Tile[]): Tile[] {
  const { x, y } = p.me.position;
  const tiles: Tile[] = [];
  for (let dx = -RUN_REACH; dx <= RUN_REACH; dx++) {
    for (let dy = -RUN_REACH; dy <= RUN_REACH; dy++) {
      const to = tile(x + dx, y + dy);
      const first = tile(x + Math.sign(dx), y + Math.sign(dy));
      const clear = (t: Tile) => p.game.isWalkable(t) && !others.some((o) => sameTile(o, t));
      if (clear(to) && clear(first)) {
        tiles.push(to);
      }
    }
  }
  return tiles;
}

/**
 * Returns the tile that keeps the healer from moving, or the player's own tile if none does better. Healers step before
 * players, so the player's tile now decides the healer's next step, and the tile they move to decides the one after.
 * The pick stops that later step if any tile in reach can, else the nearest tile next to the healer, e.g. to pin it in
 * a corner with the healer player.
 */
export function pinningTile(p: PlayerApi, healer: HealerView): Tile {
  const me = p.me.position;
  const others = p.game.players("healer").map(({ position }) => position);
  const next = stepPast(p, healer.position, healer.destination, [...others, me]);
  // a tile that stops the step wins, the nearest first; else the tile next to the healer nearest the player
  const score = (t: Tile) => {
    const after = stepPast(p, next, healer.destination, [...others, t]);
    return sameTile(after, next) ? chebyshev(t, me) : 100 + chebyshev(t, next) * 10 + chebyshev(t, me);
  };
  const tiles = reachable(p, others).filter((t) => !sameTile(t, next));
  return tiles.reduce((best, t) => (score(t) < score(best) ? t : best), me);
}
