import type { Command, HealerView, PlayerApi, Role, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { DISTRACTION_FOOD, EAST_TRAP, NORTH_OF_TRAP, SOUTH_WEST_OF_TRAP } from "../../tiles";

const ROLES: readonly Role[] = ["attacker", "collector", "healer", "defender"];

/**
 * Returns a check, to call every tick, of whether a teammate has phased the player: walked off or run through the
 * player's tile while the player stood still, as the player sees it. Penance then walk through the player. It ends once
 * the player moves or a teammate stands on the tile again.
 */
export function phaseWatch(p: PlayerApi): () => boolean {
  let phased = false;
  let standing = p.me.position;
  let seen = new Map<number, Tile>();
  return () => {
    const others = ROLES.flatMap((role) => p.game.players(role)).filter(({ slot }) => slot !== p.me.slot);
    if (!sameTile(standing, p.me.position)) {
      phased = false;
      standing = p.me.position;
    }
    for (const { slot, position } of others) {
      const was = seen.get(slot);
      if (
        was !== undefined &&
        !sameTile(was, position) &&
        passedOver(was, position).some((t) => sameTile(t, standing))
      ) {
        phased = true;
      }
    }
    if (others.some(({ position }) => sameTile(position, standing))) {
      phased = false;
    }
    seen = new Map(others.map(({ slot, position }) => [slot, position]));
    return phased;
  };
}

// the tiles a move leaves: the start, and a run's first step, diagonal first
function passedOver(from: Tile, to: Tile): Tile[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const run = Math.max(Math.abs(dx), Math.abs(dy)) === 2;
  return run ? [from, tile(from.x + Math.sign(dx), from.y + Math.sign(dy))] : [from];
}

/**
 * Stands on the tile until done, and steps to the tile beside it and back whenever a teammate phases the player there,
 * so penance keep bumping into the player.
 */
export function* holdTile(p: PlayerApi, at: Tile, aside: Tile, done: () => boolean): ScriptSteps {
  const phased = phaseWatch(p);
  while (!done()) {
    // the watch sees every tick, so a teammate running through on the tick of arrival counts too
    const isPhased = phased();
    const on = sameTile(p.me.position, at);
    if (on && isPhased) {
      yield* p.send(p.clicks.walk(aside));
      yield* p.send(p.clicks.walk(at));
    } else if (!on && (p.me.destination === null || !sameTile(p.me.destination, at))) {
      yield* p.send(p.clicks.walk(at));
    } else {
      yield* p.wait();
    }
  }
}

// the tiles a defender holds runners off from, where a teammate's step through would phase them
const HELD_TILES = [NORTH_OF_TRAP, DISTRACTION_FOOD, SOUTH_WEST_OF_TRAP];

/**
 * Returns the tiles a teammate's step through would phase the defender on: the trap food tile while the defender stands
 * on it or walks to it, the distraction food tile while they stand on it, with the trap food tile they go back to, and
 * the food south-west of the trap while they stand on it. The walk to the distraction tile doesn't count, since the
 * Hendi triangle ends there too.
 */
function defendersHeldTiles(p: PlayerApi): Tile[] {
  const [defender] = p.game.players("defender");
  if (defender === undefined) {
    return [];
  }
  const { position, destination } = defender;
  if (sameTile(destination ?? position, NORTH_OF_TRAP)) {
    return [NORTH_OF_TRAP];
  }
  if (destination !== null) {
    return [];
  }
  if (sameTile(position, DISTRACTION_FOOD)) {
    return [DISTRACTION_FOOD, NORTH_OF_TRAP];
  }
  return sameTile(position, SOUTH_WEST_OF_TRAP) ? [SOUTH_WEST_OF_TRAP] : [];
}

/**
 * Returns whether the player shares a tile the defender holds runners off from (e.g. the trap food), where a step off
 * would phase the defender. A defender who clicked away still counts until they move, since their walk starts a tick
 * later (user).
 */
export function onDefendersTile(p: PlayerApi): boolean {
  const [defender] = p.game.players("defender");
  return (
    defender !== undefined &&
    sameTile(defender.position, p.me.position) &&
    HELD_TILES.some((held) => sameTile(held, p.me.position))
  );
}

function crosses(p: PlayerApi, commands: Command[], at: Tile): boolean {
  return p.previewSteps(...commands).some((step) => sameTile(step, at));
}

/** Returns whether the commands, or the player's current path without any, walk onto or through the defender's tile. */
export function crossesDefender(p: PlayerApi, ...commands: Command[]): boolean {
  return defendersHeldTiles(p).some((held) => crosses(p, commands, held));
}

function besideOf({ x, y }: Tile): Tile[] {
  return [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
}

// how far from the defender's tile a walk around it may pass
const DETOUR_RANGE = 2;

// the tiles a walk to `to` can go through instead, around the defender's tile
function waypointsAround(kept: Tile): Tile[] {
  const around: Tile[] = [];
  for (let dx = -DETOUR_RANGE; dx <= DETOUR_RANGE; dx++) {
    for (let dy = -DETOUR_RANGE; dy <= DETOUR_RANGE; dy++) {
      if (dx !== 0 || dy !== 0) {
        around.push(tile(kept.x + dx, kept.y + dy));
      }
    }
  }
  return around;
}

/**
 * Returns the command, unless it could walk the player onto or through a tile the defender holds runners off from
 * (user). A feed that could walks to the closest tile north, south, east or west of the healer's next step instead, or
 * around the held tile when none is open, and feeds once beside the healer. A walk goes by the waypoint around the
 * defender that leaves the least way to go. With no way around, or on the defender's tile already, the player stops
 * where they stand.
 */
export function keepOffDefender(p: PlayerApi, command: Command, target?: HealerView): Command {
  if (onDefendersTile(p)) {
    return p.clicks.walk(p.me.position);
  }
  const held = defendersHeldTiles(p);
  const kept = held.find((at) => mayCross(p, command, at, target));
  if (kept === undefined) {
    return command;
  }
  return p.clicks.walk(detour(p, command, { kept, held }, target) ?? p.me.position);
}

// Whether the command walks onto or through the tile. A feed's path re-aims as its healer moves, which a preview misses,
// so a feed counts once the tile lies between the player and the healer's next step, unless it lands from beside the
// healer.
function mayCross(p: PlayerApi, command: Command, kept: Tile, target?: HealerView): boolean {
  if (command.type !== "interact" || target === undefined) {
    return crosses(p, [command], kept);
  }
  const feedsInPlace =
    besideOf(target.position).some((at) => sameTile(at, p.me.position)) && !reaimCrosses(p, target, kept);
  if (sameTile(p.me.position, kept)) {
    return !feedsInPlace || !sameTile(target.nextPosition, target.position);
  }
  return between(kept, p.me.position, target.nextPosition) && !feedsInPlace;
}

/**
 * Returns the tile a feed re-aims at as its healer steps away, which a preview of the feed misses: the tile north,
 * south, east or west of the healer's next step closest to the player. Null while the healer stands still.
 */
export function feedReaimTile(p: PlayerApi, { position, nextPosition }: HealerView): Tile | null {
  return sameTile(position, nextPosition) ? null : nearestBeside(p, nextPosition);
}

/**
 * Returns the tiles a feed may re-aim at for each step the healer could take, e.g. when a roaming healer picks a new
 * destination or a healer follows a runner that steps first.
 */
export function feedReaimTiles(p: PlayerApi, { position }: HealerView): Tile[] {
  const steps = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tile(position.x + dx, position.y + dy)));
  return steps.filter((at) => !sameTile(at, position) && p.game.isWalkable(at)).map((at) => nearestBeside(p, at));
}

/** Returns the tile north, south, east or west of the given one closest to the player, where a feed on a healer there ends. */
export function nearestBeside(p: PlayerApi, healerAt: Tile): Tile {
  const distance = (at: Tile) => (at.x - p.me.position.x) ** 2 + (at.y - p.me.position.y) ** 2;
  return besideOf(healerAt).reduce((best, at) => (distance(at) < distance(best) ? at : best));
}

// whether a feed re-aims across the tile as the healer steps away, e.g. onto the trap
function reaimCrosses(p: PlayerApi, healer: HealerView, kept: Tile): boolean {
  const reaim = feedReaimTile(p, healer);
  return reaim !== null && (sameTile(reaim, kept) || crosses(p, [p.clicks.walk(reaim)], kept));
}

// whether the tile lies within a tile of the box the two tiles span
function between(at: Tile, a: Tile, b: Tile): boolean {
  const within = (value: number, from: number, to: number) =>
    value >= Math.min(from, to) - 1 && value <= Math.max(from, to) + 1;
  return within(at.x, a.x, b.x) && within(at.y, a.y, b.y);
}

// The tile to walk to instead, off every held tile, which leaves the least way to go: beside the healer for a feed, or
// else around the kept tile, e.g. from the trap's tile, where every way beside the healer crosses the defender.
function detour(
  p: PlayerApi,
  command: Command,
  { kept, held }: { kept: Tile; held: readonly Tile[] },
  target?: HealerView,
): Tile | undefined {
  const goal = target?.nextPosition ?? (command.type === "walk" ? command.target : p.me.position);
  const cost = (to: Tile) => p.previewSteps(p.clicks.walk(to)).length + chebyshev(to, goal);
  const best = (options: Tile[]) =>
    options
      .filter(
        (to) => p.game.isWalkable(to) && held.every((at) => !sameTile(to, at) && !crosses(p, [p.clicks.walk(to)], at)),
      )
      .sort((a, b) => cost(a) - cost(b))[0];
  return (target === undefined ? undefined : best(besideOf(target.nextPosition))) ?? best(waypointsAround(kept));
}

// how far from the east trap a defender's tile is one runners pass, where a phase lets them through
const BY_THE_TRAP = 2;

/**
 * Returns the walk, unless it would take the player through the tile the defender stands on or walks to by the trap
 * with runners left (e.g. east of it on a run past), which would phase them (user). It then goes by the waypoint around
 * that tile that leaves the least way to go, or stops where it stands without one. Elsewhere, e.g. on the launcher
 * stand, teammates share the defender's tile.
 */
export function keepOffDefendersTile(p: PlayerApi, command: Command): Command {
  const [defender] = p.game.players("defender");
  const kept = defender === undefined ? null : (defender.destination ?? defender.position);
  const byTheTrap = kept !== null && p.game.runnersLeft > 0 && chebyshev(kept, EAST_TRAP) <= BY_THE_TRAP;
  if (kept === null || !byTheTrap || !crosses(p, [command], kept)) {
    return command;
  }
  return p.clicks.walk(detour(p, command, { kept, held: [kept] }) ?? p.me.position);
}

// the most ticks a walk around the defender takes before it gives up
const WALK_LIMIT = 60;

/**
 * Walks to the tile like `walkTo`, around the defender while they stand on the trap food, and waits there while no way
 * around is open. Stops once `done` holds, and gives up after 60 ticks.
 */
export function* walkOffDefender(p: PlayerApi, to: Tile, done: () => boolean = () => false): ScriptSteps {
  for (let tick = 0; tick < WALK_LIMIT && !sameTile(p.me.position, to) && !done(); tick++) {
    const command = keepOffDefender(p, p.clicks.walk(to));
    const heading = command.type === "walk" ? command.target : to;
    const onTheWay = p.me.destination !== null && sameTile(p.me.destination, heading);
    yield* onTheWay ? p.wait() : p.send(command);
    // a path to the tile itself that ends short of it, e.g. one it can't reach
    if (sameTile(heading, to) && p.me.destination === null && !sameTile(p.me.position, to)) {
      return;
    }
  }
}
