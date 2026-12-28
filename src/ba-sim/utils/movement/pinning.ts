import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { healerHeading } from "../penance/healer-targets";

// a running player covers 2 tiles a tick
const RUN_REACH = 2;

// The healer's step toward its destination: across first, then up or down with both columns clear. Players block it.
// Scripts can't see walls between tiles, so this may return a step that a wall would stop.
function stepPast(p: PlayerApi, at: Tile, destination: Tile, standing: readonly Tile[]): Tile {
  const open = (t: Tile) => p.game.isWalkable(t) && !standing.some((s) => sameTile(s, t));
  const dx = Math.sign(destination.x - at.x);
  const dy = Math.sign(destination.y - at.y);
  const x = dx !== 0 && open(tile(at.x + dx, at.y)) ? at.x + dx : at.x;
  const y = dy !== 0 && [tile(at.x, at.y + dy), tile(x, at.y + dy)].every(open) ? at.y + dy : at.y;
  return tile(x, y);
}

// the tiles within a run of up to 2 steps, with no other player on the first step so that the run never phases one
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
 * Returns the tile to stand on that keeps the healer from moving, e.g. to pin it in a corner with the healer player.
 * Healers step before players, so the player's current tile affects the healer's next step, and the tile they move to
 * affects the one after. This picks a tile that blocks that later step, or else the nearest one beside the healer.
 * Returns the player's own tile if none is better.
 *
 * @category Phasing and blocking
 */
export function pinningTile(p: PlayerApi, healer: HealerView): Tile {
  const me = p.me.position;
  const others = p.game.players("healer").map(({ position }) => position);
  const heading = healerHeading(p, healer);
  const next = stepPast(p, healer.position, heading, [...others, me]);
  // prefer the nearest tile that blocks the step, then the tile beside the healer nearest the player
  const score = (t: Tile) => {
    const after = stepPast(p, next, heading, [...others, t]);
    return sameTile(after, next) ? chebyshev(t, me) : 100 + chebyshev(t, next) * 10 + chebyshev(t, me);
  };
  const tiles = reachable(p, others).filter((t) => !sameTile(t, next));
  return tiles.reduce((best, t) => (score(t) < score(best) ? t : best), me);
}

// how many of the healer's steps ahead to look for a tile to block
const BLOCK_LOOKAHEAD = 3;

/**
 * Returns the first tile on the healer's likely way, e.g. to a teammate it targets, where the player can
 * arrive in time to block it. Returns null if there is none. A click moves the player on the next tick, and healers
 * step before players, so the player has to arrive on the tick before the healer would step there. Only straight steps
 * can be blocked, since a blocked diagonal step slides along the other axis. `accept` filters the tiles, e.g. to leave
 * out ones in a runner's path.
 */
export function blockingTile(
  p: PlayerApi,
  healer: HealerView,
  accept: (at: Tile) => boolean = () => true,
): Tile | null {
  const me = p.me.position;
  const others = p.game
    .players("healer")
    .map(({ position }) => position)
    .filter((at) => !sameTile(at, me));
  const heading = healerHeading(p, healer);
  let at = healer.position;
  for (let k = 1; k <= BLOCK_LOOKAHEAD; k++) {
    const next = stepPast(p, at, heading, others);
    if (sameTile(next, at)) {
      return null;
    }
    const stops = sameTile(stepPast(p, at, heading, [...others, next]), at);
    const arrival = sameTile(next, me) ? 0 : p.previewLandings(p.clicks.walk(next)).length;
    if (stops && arrival < k && accept(next)) {
      return next;
    }
    at = next;
  }
  return null;
}
