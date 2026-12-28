import type { DefenderApi, HealerView, PlayerApi, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { penanceStep } from "../movement/moving";
import { follows } from "./east-relure";
import { EAST_CANNON } from "../../tiles";
import { luredTo } from "../penance/healer-targets";

/**
 * The east side of the east cannon's platform, where penance can't spray the defender. Healers walking south beside the
 * platform stop on (43,34), (43,33) or (43,32), depending on how far behind they are. The launcher is out of reach from
 * here.
 */
export const EAST_HOLD = tile(42, 33);
// enough time for the walk from the trap, and for a follower to catch up
const SETTLE_TICKS = 24;
// the most ticks the defender pauses on a tile along the way
const LONGEST_PAUSE = 9;
// followers that stop this far north stay on the cannon's north side, and ones this far west are in the cubby
const NORTH_SIDE = 35;
const CUBBY_X = 42;
// The cost of each healer in a bad spot: one that sprays the defender, one north of the cannon, two important ones
// together, an important one sharing with another, or one in the cubby with over half its health, out of the reds'
// splash.
const COST = { sprayed: 20, north: 5, together: 4, shared: 3, cubby: 2 };
// The two ways from the trap to the ramp south of the cannon: straight there, or south first. Going south first brings
// followers from farther north around the east side. The launcher's own path goes around the north.
const RAMP = tile(41, 30);
const UP_THE_RAMP = tile(41, 32);
const SOUTH_FIRST = tile(46, 30);
const SOUTH_TO_RAMP = [tile(44, 30), tile(42, 29), RAMP];
const EAST_SIDE = 43;

/** A route to the cannon. */
export interface Exit {
  readonly to: Tile;
  /** The tile to click next, or the defender's own to pause. */
  readonly click: Tile;
  /** The tiles the defender is on at the start of each coming tick. */
  readonly route: readonly Tile[];
  readonly cost: number;
}

/**
 * Returns the exit that leaves the healers in the best spots and arrives by the time. Ties go to the launcher, then the
 * shortest route.
 */
export function bestExit(d: DefenderApi, important: readonly number[], arriveBy: number): Exit {
  const ticksLeft = Math.round((arriveBy - d.time) / TICK);
  const exits = [EAST_CANNON, EAST_HOLD]
    .flatMap((to) => waysTo(d, to).flatMap((way) => withPauses(d, way, ticksLeft)))
    .map((way) => ({ ...way, cost: exitCost(d, way.route, important) }));
  return exits.reduce((best, exit) => (exit.cost < best.cost ? exit : best));
}

type Way = Omit<Exit, "cost">;

function waysTo(d: DefenderApi, to: Tile): Way[] {
  const { position } = d.me;
  const landings = (at: Tile) => [position, ...d.previewLandings(d.clicks.walk(at))];
  if (position.x <= EAST_SIDE || position.y <= SOUTH_FIRST.y) {
    return [{ to, click: to, route: landings(to) }];
  }
  return [
    { to, click: RAMP, route: [...landings(RAMP), UP_THE_RAMP, to] },
    { to, click: SOUTH_FIRST, route: [...landings(SOUTH_FIRST), ...SOUTH_TO_RAMP, UP_THE_RAMP, to] },
  ];
}

// the route itself, plus versions that pause on a tile along it and still arrive in time
function withPauses(d: DefenderApi, way: Way, ticksLeft: number): Way[] {
  const { route } = way;
  const spare = Math.max(0, Math.min(LONGEST_PAUSE, ticksLeft - (route.length - 1)));
  const paused = Array.from({ length: spare }, (_, i) => i + 1).flatMap((ticks) =>
    route.slice(0, -1).map((at, i) => ({
      ...way,
      click: i === 0 ? d.me.position : way.click,
      route: [...route.slice(0, i), ...Array.from({ length: ticks }, () => at), ...route.slice(i)],
    })),
  );
  return [way, ...paused];
}

/** A healer lured onto a player, and the tile it would stop on: null when it sprays the player first. */
interface Stop {
  readonly healer: HealerView;
  readonly mine: boolean;
  readonly at: Tile | null;
}

// how badly the route leaves the healers, or 0 if each important one has its own tile in the reds' splash
function exitCost(d: DefenderApi, route: readonly Tile[], important: readonly number[]): number {
  const stops = d.game.healers.flatMap((healer): Stop[] => {
    const on = luredTo(d, healer);
    if (healer.dying || on === null) {
      return [];
    }
    const mine = follows(d, healer);
    return [{ healer, mine, at: followerStop(d, healer.position, mine ? route : [on]) }];
  });
  const costs = stops.map((stop) => {
    const own = stop.mine ? ownCost(stop, important) : 0;
    return important.includes(stop.healer.id) ? own + sharingCost(stop, stops, important) : own;
  });
  return costs.reduce((sum, cost) => sum + cost, 0);
}

// the cost of where the defender's own healer stops
function ownCost({ healer, at }: Stop, important: readonly number[]): number {
  if (at !== null && at.y >= NORTH_SIDE) {
    return COST.north;
  }
  if (!important.includes(healer.id)) {
    return 0;
  }
  if (at === null) {
    return COST.sprayed;
  }
  return at.x <= CUBBY_X && healer.hitpoints > healer.maxHitpoints / 2 ? COST.cubby : 0;
}

function sharingCost({ healer, at }: Stop, stops: readonly Stop[], important: readonly number[]): number {
  const sharing = stops.filter(
    (other) => other.healer.id !== healer.id && at !== null && other.at !== null && sameTile(other.at, at),
  );
  if (sharing.length === 0) {
    return 0;
  }
  return sharing.some((other) => important.includes(other.healer.id)) ? COST.together : COST.shared;
}

// The tile a healer stops on while following a player, given the player's tile at the start of each tick. Null if it
// reaches the player and sprays.
function followerStop(p: PlayerApi, from: Tile, route: readonly Tile[]): Tile | null {
  let at = from;
  for (let tick = 0; tick < SETTLE_TICKS; tick++) {
    const player = route[Math.min(tick, route.length - 1)]!;
    at = penanceStep(p, at, besideNearest(at, player));
    if (Math.abs(at.x - player.x) + Math.abs(at.y - player.y) <= 1 && !sameTile(player, EAST_HOLD)) {
      return null;
    }
  }
  return at;
}

/** Returns the tile beside the player that's nearest to the healer, which it walks to. */
export function besideNearest(from: Tile, { x, y }: Tile): Tile {
  const around = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
  const distance = (t: Tile) => (t.x - from.x) ** 2 + (t.y - from.y) ** 2;
  return around.reduce((best, t) => (distance(t) < distance(best) ? t : best));
}
