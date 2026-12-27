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

// an option for this tick, with the tile it lands the player on. A null click keeps the current path.
interface FirstLanding {
  readonly click: Tile | null;
  readonly landing: Tile;
}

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
  const left = ({ landing }: FirstLanding) => chebyshev(landing, goal.aim);
  const [best] = soonest(p, firsts, search).sort((a, b) => left(a) - left(b));
  return best === undefined || best.click === null ? null : p.clicks.walk(best.click);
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
function firstLandings(p: PlayerApi, aim: Tile): FirstLanding[] {
  const me = p.me.position;
  const going = p.previewLandings()[0] ?? me;
  const clicks = [aim, me, ...runReach(p, me)];
  const seen = new Set([key(going)]);
  const firsts: FirstLanding[] = [{ click: null, landing: going }];
  for (const click of clicks) {
    const landing = p.previewLandings(p.clicks.walk(click))[0] ?? me;
    if (!seen.has(key(landing))) {
      seen.add(key(landing));
      firsts.push({ click, landing });
    }
  }
  return firsts;
}

// Returns the options that can reach the goal soonest, or all of them if none can in time. One search covers every
// option: it goes ahead tick by tick until one arrives, then back to see which options lead there.
function soonest(p: PlayerApi, firsts: FirstLanding[], { inBox, accepts, blocked }: Search): FirstLanding[] {
  const reach = remembered((at) => [at, ...runReach(p, at)].filter(inBox));
  const arrives = (at: Tile, landing: number) => accepts(at, landing) && staysClear(at, landing, blocked);
  const layers = [firsts.map(({ landing }) => landing)];
  let arrived = layers[0]!.filter((at) => arrives(at, 0));
  for (let landing = 1; arrived.length === 0 && landing <= HORIZON; landing++) {
    const next = new Map<string, Tile>();
    for (const to of layers
      .at(-1)!
      .flatMap(reach)
      .filter((at) => !blocked(at, landing))) {
      next.set(key(to), to);
    }
    layers.push([...next.values()]);
    arrived = layers.at(-1)!.filter((at) => arrives(at, landing));
  }
  if (arrived.length === 0) {
    return firsts;
  }
  let onTheWay = new Set(arrived.map(key));
  for (const layer of layers.slice(0, -1).reverse()) {
    const leadsThere = (at: Tile) => reach(at).some((to) => onTheWay.has(key(to)));
    onTheWay = new Set(layer.filter(leadsThere).map(key));
  }
  return firsts.filter(({ landing }) => onTheWay.has(key(landing)));
}

function remembered(reach: (at: Tile) => Tile[]): (at: Tile) => Tile[] {
  const known = new Map<string, Tile[]>();
  return (at) => {
    const tiles = known.get(key(at)) ?? reach(at);
    known.set(key(at), tiles);
    return tiles;
  };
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
