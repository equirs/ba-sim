import type { Command, PlayerApi, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { blockedAtLanding, type RunnerGuard } from "./moving";

// how many ticks ahead a path is planned
const HORIZON = 12;
// how many ticks after arriving the player's tile has to stay clear of runners' steps
const STOP_TICKS = 3;
// a running player covers 2 tiles a tick
const RUN = 2;
// how far around the player and the aim to search
const MARGIN = 4;

/**
 * Where a planned path ends: any tile that the goal accepts for that landing (0 for this tick), on the way to the aim.
 */
export interface PathGoal {
  readonly aim: Tile;
  readonly accepts?: (at: Tile, landing: number) => boolean;
}

type Blocked = (at: Tile, landing: number) => boolean;

interface Search {
  readonly inBox: (at: Tile) => boolean;
  readonly accepts: (at: Tile, landing: number) => boolean;
  readonly blocked: Blocked;
}

/**
 * Returns the click that reaches the goal soonest without the player landing in a guarded runner's path. Returns null
 * to keep the current path, or to stand still without one. The client's pathing gives the first landing of each
 * candidate. The rest is a tick by tick search over walkable tiles. It can't see walls between tiles, so callers should
 * plan again every tick.
 */
export function stepAroundRunners(p: PlayerApi, goal: PathGoal, guard: RunnerGuard): Command | null {
  const accepts = goal.accepts ?? ((at: Tile) => sameTile(at, goal.aim));
  const search: Search = { inBox: searchBox(p.me.position, goal.aim), accepts, blocked: blockedTiles(p, guard) };
  const firsts = firstLandings(p, goal.aim).filter(({ landing }) => !search.blocked(landing, 0));
  let best: { click: Tile | null; arrival: number; left: number } | null = null;
  for (const { click, landing } of firsts) {
    const arrival = earliestArrival(p, landing, search);
    const left = chebyshev(landing, goal.aim);
    if (best === null || arrival < best.arrival || (arrival === best.arrival && left < best.left)) {
      best = { click, arrival, left };
    }
  }
  return best?.click === null || best === null ? null : p.clicks.walk(best.click);
}

// the tiles where the player would block a runner, for each landing
function blockedTiles(p: PlayerApi, guard: RunnerGuard): Blocked {
  const sets = Array.from({ length: HORIZON + STOP_TICKS + 1 }, (_, landing) => {
    return new Set(blockedAtLanding(p, landing, guard).map(key));
  });
  return (at, landing) => sets[landing]?.has(key(at)) ?? false;
}

// Every option for this tick, along with the tile the client's pathing lands on: no click, a click on the aim,
// stopping, or a click on a tile within a run.
function firstLandings(p: PlayerApi, aim: Tile): { click: Tile | null; landing: Tile }[] {
  const me = p.me.position;
  const going = p.previewLandings()[0] ?? me;
  const clicks = [aim, me, ...runReach(p, me)];
  const seen = new Set([key(going)]);
  const firsts: { click: Tile | null; landing: Tile }[] = [{ click: null, landing: going }];
  for (const click of clicks) {
    const landing = p.previewLandings(p.clicks.walk(click))[0] ?? me;
    if (!seen.has(key(landing))) {
      seen.add(key(landing));
      firsts.push({ click, landing });
    }
  }
  return firsts;
}

// the first landing on a tile that the goal accepts and that stays clear, or Infinity if it's too many ticks ahead
function earliestArrival(p: PlayerApi, start: Tile, { inBox, accepts, blocked }: Search): number {
  let frontier = [start];
  for (let landing = 0; landing <= HORIZON; landing++) {
    if (frontier.some((at) => accepts(at, landing) && staysClear(at, landing, blocked))) {
      return landing;
    }
    const next = new Map<string, Tile>();
    const open = (to: Tile) => inBox(to) && !blocked(to, landing + 1);
    for (const to of frontier.flatMap((at) => [at, ...runReach(p, at)]).filter(open)) {
      next.set(key(to), to);
    }
    frontier = [...next.values()];
  }
  return Infinity;
}

function staysClear(at: Tile, landing: number, blocked: Blocked): boolean {
  return Array.from({ length: STOP_TICKS }, (_, i) => landing + i).every((l) => !blocked(at, l));
}

// the walkable tiles within a tick's run of the tile, with 2-tile moves going through a walkable tile
function runReach(p: PlayerApi, from: Tile): Tile[] {
  const tiles: Tile[] = [];
  for (let dx = -RUN; dx <= RUN; dx++) {
    for (let dy = -RUN; dy <= RUN; dy++) {
      const to = tile(from.x + dx, from.y + dy);
      const through = tile(from.x + Math.sign(dx), from.y + Math.sign(dy));
      const far = Math.max(Math.abs(dx), Math.abs(dy)) === RUN;
      if ((dx !== 0 || dy !== 0) && p.game.isWalkable(to) && (!far || p.game.isWalkable(through))) {
        tiles.push(to);
      }
    }
  }
  return tiles;
}

function searchBox(a: Tile, b: Tile): (at: Tile) => boolean {
  const [minX, maxX] = [Math.min(a.x, b.x) - MARGIN, Math.max(a.x, b.x) + MARGIN];
  const [minY, maxY] = [Math.min(a.y, b.y) - MARGIN, Math.max(a.y, b.y) + MARGIN];
  return ({ x, y }) => x >= minX && x <= maxX && y >= minY && y <= maxY;
}

function key({ x, y }: Tile): string {
  return `${x},${y}`;
}
