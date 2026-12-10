import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";

// the lure tiles below the horn of glory platform, west to east. A healer following a player on the platform walks
// down that player's column onto the lure tile in it, or onto (48,24) from further east.
const LURE_TILES = [tile(46, 22), tile(47, 23), tile(48, 24)];
const PLATFORM_ROWS = { top: 16, bottom: 21 };
// the platform row the player lures from
const LURE_ROW = 19;
// the column of (47,23), where the stagger starts. The main capes on (46,20) and brings the healers lured onto it to
// (46,22), as it has no time to stagger (user).
const FIRST_COLUMN = 1;
// the most healers a lure tile should take, so the healer player can tell them apart by their health bars (user)
const MOST_ON_A_TILE = 2;

// the lure tile a healer following a player on the tile lands on, by index, or null off the platform
function lureIndex(at: Tile): number | null {
  const onPlatform = at.y >= PLATFORM_ROWS.top && at.y <= PLATFORM_ROWS.bottom && at.x >= LURE_TILES[0]!.x;
  return onPlatform ? Math.min(at.x - LURE_TILES[0]!.x, LURE_TILES.length - 1) : null;
}

/**
 * Returns how many healers each lure tile has or will have: those on it or stepping onto it, and those following a
 * teammate in its column on the platform. The player's own further back don't count, since they follow it east.
 */
function lureLoads(p: PlayerApi): number[] {
  const loads = LURE_TILES.map(() => 0);
  const count = (i: number | null) => {
    if (i !== null) {
      loads[i]!++;
    }
  };
  const living = p.game.healers.filter(({ dying }) => !dying);
  for (const healer of living) {
    const on = LURE_TILES.findIndex((lure) => sameTile(lure, healer.position) || sameTile(lure, healer.nextPosition));
    count(on !== -1 ? on : comingDown(p, healer));
  }
  return loads;
}

// the lure tile the healer is walking down to, if it follows a teammate on the platform
function comingDown(p: PlayerApi, { target }: HealerView): number | null {
  const teammate = target?.kind === "player" && !sameTile(target.position, p.me.position);
  return teammate ? lureIndex(target.position) : null;
}

/**
 * Stands on the platform above the first lure tile from (47,23) east that has room for another healer, so the healers
 * following the player land at most 2 to a tile and the healer player can tell them apart (user). With every tile full,
 * it takes the least loaded. It only moves east, since a step west pulls the landed healers off their tiles. Stops once
 * none of the healers with the ids is alive.
 */
export function* staggerLures(p: PlayerApi, ids: readonly number[]): ScriptSteps {
  let column = FIRST_COLUMN;
  while (p.game.healers.some(({ id, dying }) => ids.includes(id) && !dying)) {
    const loads = lureLoads(p);
    const east = loads.map((load, i) => ({ load, i })).filter(({ i }) => i >= column);
    const open = east.find(({ load }) => load < MOST_ON_A_TILE);
    column = (open ?? [...east].sort((a, b) => a.load - b.load)[0]!).i;
    const spot = tile(LURE_TILES[column]!.x, LURE_ROW);
    const heading = p.me.destination !== null && sameTile(p.me.destination, spot);
    yield* sameTile(p.me.position, spot) || heading ? p.wait() : p.send(p.clicks.walk(spot));
  }
}
