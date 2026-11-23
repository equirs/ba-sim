import type { Command, HealerView, PlayerApi, Role, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";
import { NORTH_OF_TRAP } from "../tiles";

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

/**
 * Returns the trap food tile while the defender stands on it or walks to it, where a teammate's step through would phase
 * them.
 */
export function defenderOnTrapFood(p: PlayerApi): Tile | null {
  const [defender] = p.game.players("defender");
  if (defender === undefined) {
    return null;
  }
  const { position, destination } = defender;
  const there = destination === null ? sameTile(position, NORTH_OF_TRAP) : sameTile(destination, NORTH_OF_TRAP);
  return there ? NORTH_OF_TRAP : null;
}

function crosses(p: PlayerApi, commands: Command[], at: Tile): boolean {
  return p.previewSteps(...commands).some((step) => sameTile(step, at));
}

/** Returns whether the commands, or the player's current path without any, walk onto or through the defender's tile. */
export function crossesDefender(p: PlayerApi, ...commands: Command[]): boolean {
  const kept = defenderOnTrapFood(p);
  return kept !== null && crosses(p, commands, kept);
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
 * Returns the command, unless it could walk the player onto or through the defender's tile while the defender stands on
 * the trap food or heads there (user). A feed that could walks to the closest tile north, south, east or west of the
 * healer's next step instead, and feeds once beside the healer. A walk goes by the waypoint around the defender that
 * leaves the least way to go. With no way around, or on the defender's tile already, the player stops where they stand.
 */
export function keepOffDefender(p: PlayerApi, command: Command, target?: HealerView): Command {
  const kept = defenderOnTrapFood(p);
  if (kept === null || !mayCross(p, command, kept, target)) {
    return command;
  }
  // a step off the defender's tile phases them too, so the player stays until they leave
  const stay = sameTile(p.me.position, kept);
  return p.clicks.walk((stay ? undefined : detour(p, command, kept, target)) ?? p.me.position);
}

// Whether the command walks onto or through the tile. A feed's path re-aims as its healer moves, which a preview misses,
// so a feed counts once the tile lies between the player and the healer's next step, unless it lands from beside the
// healer.
function mayCross(p: PlayerApi, command: Command, kept: Tile, target?: HealerView): boolean {
  if (command.type !== "interact" || target === undefined) {
    return crosses(p, [command], kept);
  }
  const feedsInPlace = besideOf(target.position).some((at) => sameTile(at, p.me.position));
  if (sameTile(p.me.position, kept)) {
    return !feedsInPlace || !sameTile(target.nextPosition, target.position);
  }
  return between(kept, p.me.position, target.nextPosition) && !feedsInPlace;
}

// whether the tile lies within a tile of the box the two tiles span
function between(at: Tile, a: Tile, b: Tile): boolean {
  const within = (value: number, from: number, to: number) =>
    value >= Math.min(from, to) - 1 && value <= Math.max(from, to) + 1;
  return within(at.x, a.x, b.x) && within(at.y, a.y, b.y);
}

// the tile to walk to instead, which keeps off the kept tile and leaves the least way to go
function detour(p: PlayerApi, command: Command, kept: Tile, target?: HealerView): Tile | undefined {
  const goal = target?.nextPosition ?? (command.type === "walk" ? command.target : p.me.position);
  const options = target === undefined ? waypointsAround(kept) : besideOf(target.nextPosition);
  const cost = (to: Tile) => p.previewSteps(p.clicks.walk(to)).length + chebyshev(to, goal);
  return options
    .filter((to) => p.game.isWalkable(to) && !sameTile(to, kept) && !crosses(p, [p.clicks.walk(to)], kept))
    .sort((a, b) => cost(a) - cost(b))[0];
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
