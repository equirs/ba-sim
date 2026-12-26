import type { DefenderApi, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { TICK } from "../../core/time";
import { EAST_LAUNCHER_STAND } from "../cannon/rp-sidestep";
import { penanceStep } from "../movement/moving";
import { livingHealer } from "../penance/last-seen";
import { follows } from "./east-relure";

// The north-east corner of the east cannon's platform, where penance can't spray the defender. Healers coming down the
// east side stop on (43,34), (43,33) or (43,32) by how far behind they are, but the launcher is out of reach.
const EAST_HOLD = tile(42, 33);
// long enough for a follower to walk from the trap to the cannon
const SETTLE_TICKS = 16;
// the most ticks the defender stops on a tile along the way
const LONGEST_PAUSE = 5;
// followers that stop this far north stay on the cannon's north side, and those this far west in the cubby
const NORTH_SIDE = 35;
const CUBBY_X = 42;
// What each healer in a bad spot costs an exit: two important ones together, one that sprays the defender, one out of
// the reds' splash in the cubby with over half its health, any north of the cannon, or an important one with another
const COST = { together: 4, sprayed: 20, cubby: 2, north: 2, shared: 1 };

/**
 * Which healers a defender keeps apart east of the cannon.
 *
 * @category Luring healers
 */
export interface HealerSplit {
  /** The healers that still need food, which shouldn't share a tile with another. */
  readonly important: readonly number[];
  /** The latest time the defender arrives at the cannon, unless the walk alone takes longer. */
  readonly arriveBy: number;
  /** The latest time it stops holding (42,33) for the healer player's food. */
  readonly holdUntil: number;
}

/**
 * Walks from the south to the east cannon so the healers following the defender stop on different tiles, for the healer
 * player to tell them apart. It pauses on the way so the unimportant ones end up in the cubby (42,31), out of the reds'
 * splash, and the others stay on (43,33). If important ones would still share a tile or end up in the cubby, it stands on
 * (42,33) until they ate.
 *
 * @example
 * ```ts
 * yield* splitHealersEast(d, { important: [5, 6], arriveBy: 55.2, holdUntil: 58.2 });
 * ```
 *
 * @category Luring healers
 */
export function* splitHealersEast(d: DefenderApi, { important, arriveBy, holdUntil }: HealerSplit): ScriptSteps {
  let to = EAST_LAUNCHER_STAND;
  while (!sameTile(d.me.position, to)) {
    // a healer can still pick the defender on the way, which changes where the others should stop
    const best = bestExit(d, important, Math.round((arriveBy - d.time) / TICK));
    ({ to } = best);
    const next = best.pauseNow ? d.me.position : to;
    const going = d.me.destination ?? d.me.position;
    yield* sameTile(going, next) ? d.wait() : d.send(d.clicks.walk(next));
  }
  if (sameTile(to, EAST_HOLD)) {
    d.note("held healers apart from the cannon's corner");
    yield* holdForFood(d, important, holdUntil);
  }
}

interface Exit {
  readonly to: Tile;
  readonly pauseNow: boolean;
  /** The tiles the defender is on at the start of each coming tick. */
  readonly route: readonly Tile[];
}

// the exit with the lowest cost, the launcher and the shortest first
function bestExit(d: DefenderApi, important: readonly number[], ticksLeft: number): Exit {
  const exits = [EAST_LAUNCHER_STAND, EAST_HOLD].flatMap((to) => exitsTo(d, to, ticksLeft));
  const costs = exits.map(({ route }) => exitCost(d, route, important));
  return exits[costs.indexOf(Math.min(...costs))]!;
}

// the walk to the tile, and the same with a pause on any tile along it that still arrives in time
function exitsTo(d: DefenderApi, to: Tile, ticksLeft: number): Exit[] {
  const walk = [d.me.position, ...d.previewLandings(d.clicks.walk(to))];
  const spare = Math.max(0, Math.min(LONGEST_PAUSE, ticksLeft - (walk.length - 1)));
  const paused = Array.from({ length: spare }, (_, i) => i + 1).flatMap((ticks) =>
    walk.slice(0, -1).map((at, i) => ({
      to,
      pauseNow: i === 0,
      route: [...walk.slice(0, i), ...Array.from({ length: ticks }, () => at), ...walk.slice(i)],
    })),
  );
  return [{ to, pauseNow: false, route: walk }, ...paused];
}

/** A healer lured onto a player, and the tile it would stop on: null when it sprays the player first. */
interface Stop {
  readonly healer: HealerView;
  readonly mine: boolean;
  readonly at: Tile | null;
}

// how badly the route leaves the healers, 0 with each important one on its own tile in the reds' splash
function exitCost(d: DefenderApi, route: readonly Tile[], important: readonly number[]): number {
  const stops = d.game.healers.flatMap((healer): Stop[] => {
    if (healer.dying || healer.target?.kind !== "player") {
      return [];
    }
    const mine = follows(d, healer);
    return [{ healer, mine, at: followerStop(d, healer.position, mine ? route : [healer.target.position]) }];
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

// The tile a healer following a player stops on, given the tile the player is on at the start of each tick. Null when
// it reaches the player and sprays.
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

// the tile beside the player nearest the healer, which it walks to
function besideNearest(from: Tile, { x, y }: Tile): Tile {
  const around = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
  const distance = (t: Tile) => (t.x - from.x) ** 2 + (t.y - from.y) ** 2;
  return around.reduce((best, t) => (distance(t) < distance(best) ? t : best));
}

// stands on the hold until each important follower ate or left
function* holdForFood(d: DefenderApi, important: readonly number[], until: number): ScriptSteps {
  const foods = new Map(d.game.healers.map(({ id, foodsEaten }) => [id, foodsEaten]));
  const waiting = () =>
    important.some((id) => {
      const healer = livingHealer(d, id);
      return healer !== undefined && follows(d, healer) && healer.foodsEaten <= (foods.get(id) ?? 0);
    });
  yield* d.waitUntil(() => !waiting() || d.time >= until - TICK / 2, Infinity);
}
