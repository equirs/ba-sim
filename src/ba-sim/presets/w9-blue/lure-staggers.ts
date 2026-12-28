import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { luredTo } from "../../utils/penance/healer-targets";

// Lure tiles for the horn platform, west to east. A healer following you on the platform walks down your column and
// stops on that column's lure tile, or on (48,24) if you're further east.
const LURE_TILES = [tile(46, 22), tile(47, 23), tile(48, 24)];
// platform row to lure from
const LURE_ROW = 19;
// Start staggering from (47,23)'s column. Main capes on (46,20) and brings their healers to (46,22), no time to
// stagger.
const FIRST_COLUMN = 1;
// any more healers on a tile and healer can't tell them apart by health bar
const MOST_ON_A_TILE = 2;

/**
 * Stand on the platform above the first lure tile with room for another healer, from (47,23) east. If they're all full,
 * use the one with the fewest.
 * Only moves east, stepping west pulls healers off their tiles. Stops once all of these healers are dead.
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
    yield* sameTile(p.me.position, spot) || heading ? p.wait() : p.startWalking(spot);
  }
}

/**
 * How many healers each lure tile has or will have: on it, stepping onto it, or following a teammate in its column.
 * Skip your own that are still coming, they follow you east.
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

// which lure tile it's walking to if it's on a teammate on the platform
function comingDown(p: PlayerApi, healer: HealerView): number | null {
  const on = luredTo(p, healer);
  return on !== null && !sameTile(on, p.me.position) ? lureIndex(on) : null;
}

const PLATFORM_ROWS = { top: 16, bottom: 21 };

// which lure tile (by index) a healer ends up on if it's following someone here, or null if they're off the platform
function lureIndex(at: Tile): number | null {
  const onPlatform = at.y >= PLATFORM_ROWS.top && at.y <= PLATFORM_ROWS.bottom && at.x >= LURE_TILES[0]!.x;
  return onPlatform ? Math.min(at.x - LURE_TILES[0]!.x, LURE_TILES.length - 1) : null;
}
