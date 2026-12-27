import type { Command, PlayerApi, Tile } from "../../core/api";
import { tile } from "../../core/tile";

// how far a lobby walk reaches, in tiles
const LOBBY_WALK_REACH = 10;
// south-east first, which is how players walk as they spawn after a wave; any direction works
const DIRECTIONS = [
  [1, -1],
  [0, -1],
  [1, 0],
  [-1, -1],
  [1, 1],
  [-1, 0],
  [0, 1],
  [-1, 1],
] as const;

/**
 * Returns a walk click that keeps the player walking for at least the given ticks, south-east if possible. If the wave
 * ends mid-walk, the walk carries on in the next wave's lobby, which gets the player to the ladder sooner. This also
 * works for a walk that closes the scroller's last interface on the tick the wave ends.
 *
 * @example
 * ```ts
 * yield* d.send(lobbyWalk(d));
 * ```
 *
 * @category Forcing
 */
export function lobbyWalk(p: PlayerApi, ticks = 2): Command {
  let longest: { readonly to: Tile; readonly lasts: number } = { to: p.me.position, lasts: 0 };
  for (const [dx, dy] of DIRECTIONS) {
    const to = farthestWalkable(p, dx, dy);
    const lasts = to === null ? 0 : p.previewLandings(p.clicks.walk(to)).length;
    if (lasts >= ticks) {
      return p.clicks.walk(to!);
    }
    longest = lasts > longest.lasts ? { to: to!, lasts } : longest;
  }
  return p.clicks.walk(longest.to);
}

function farthestWalkable(p: PlayerApi, dx: number, dy: number): Tile | null {
  const { x, y } = p.me.position;
  for (let off = LOBBY_WALK_REACH; off > 0; off--) {
    const to = tile(x + dx * off, y + dy * off);
    if (p.game.isWalkable(to)) {
      return to;
    }
  }
  return null;
}
