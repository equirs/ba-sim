import type { Command, HealerView, PlayerApi, Role, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import {
  DISTRACTION_FOOD,
  EAST_TRAP,
  NORTH_EAST_OF_TRAP,
  NORTH_OF_TRAP,
  NORTH_WEST_OF_TRAP,
  SOUTH_WEST_OF_TRAP,
} from "../../tiles";

const ROLES: readonly Role[] = ["attacker", "collector", "healer", "defender"];

/**
 * Returns a check for whether a teammate phased the player, which has to be called every tick. A teammate phases the
 * player by walking off or running through their tile while they stand still, which lets penance walk through them.
 * This lasts until the player moves or a teammate stands on the tile again.
 *
 * @category Phasing and blocking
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

// the tiles a move leaves: the one it starts on, and a run's first step, diagonal first
function passedOver(from: Tile, to: Tile): Tile[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const run = Math.max(Math.abs(dx), Math.abs(dy)) === 2;
  return run ? [from, tile(from.x + Math.sign(dx), from.y + Math.sign(dy))] : [from];
}

/**
 * Stands on the tile until `done`. If a teammate phases the player there, steps to the `aside` tile and back so that
 * penance keep bumping into the player.
 *
 * @category Phasing and blocking
 */
export function* holdTile(p: PlayerApi, at: Tile, aside: Tile, done: () => boolean): ScriptSteps {
  const phased = phaseWatch(p);
  while (!done()) {
    // check on every tick, since a teammate can run through on the tick the player arrives
    const isPhased = phased();
    const on = sameTile(p.me.position, at);
    if (on && isPhased) {
      yield* p.startWalking(aside);
      yield* p.startWalking(at);
    } else if (!on && (p.me.destination === null || !sameTile(p.me.destination, at))) {
      yield* p.startWalking(at);
    } else {
      yield* p.wait();
    }
  }
}

// the tiles a defender blocks runners from, where a teammate running through would phase them
const HELD_TILES = [NORTH_OF_TRAP, NORTH_EAST_OF_TRAP, DISTRACTION_FOOD, SOUTH_WEST_OF_TRAP];

// how long a runner has stood beside the defender if it's waiting, rather than walking past
const WAITING_TICKS = 2;

function waitsBeside({ dying, position, ticksStandingStill }: RunnerView, at: Tile): boolean {
  return !dying && ticksStandingStill >= WAITING_TICKS && chebyshev(position, at) <= 1;
}

// Whether a defender on the tile blocks runners from it. Defenders often only stop north-west of the trap to drop food,
// so that tile needs a runner waiting beside it.
function isHeld(p: PlayerApi, at: Tile): boolean {
  if (sameTile(at, NORTH_WEST_OF_TRAP)) {
    return p.game.runners.some((runner) => waitsBeside(runner, at));
  }
  return HELD_TILES.some((held) => sameTile(held, at));
}

/**
 * Returns the tiles where a teammate running through would phase the defender. The trap food tile counts while the
 * defender stands on it or walks to it. The others only count while the defender stands on them, since the Hendi triangle also
 * ends on the distraction tile.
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
  return isHeld(p, position) ? [position] : [];
}

/**
 * Returns whether the player shares a tile that the defender is blocking runners from, e.g. the trap food, where
 * stepping off would phase the defender. A defender who clicked away still counts until they move, a tick later.
 */
export function onDefendersTile(p: PlayerApi): boolean {
  const [defender] = p.game.players("defender");
  return defender !== undefined && sameTile(defender.position, p.me.position) && isHeld(p, p.me.position);
}

function crosses(p: PlayerApi, commands: Command[], at: Tile): boolean {
  return p.previewSteps(...commands).some((step) => sameTile(step, at));
}

/**
 * Returns whether the commands walk the player onto or through the defender's tile. Without any commands, checks the
 * player's current path.
 */
export function crossesDefender(p: PlayerApi, ...commands: Command[]): boolean {
  return defendersHeldTiles(p).some((held) => crosses(p, commands, held));
}

function besideOf({ x, y }: Tile): Tile[] {
  return [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
}

// how far from the defender's tile a detour around it can go
const DETOUR_RANGE = 2;

// the tiles around the defender's tile that a walk can go through instead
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
 * Returns the command, or a safe replacement if it could walk the player onto or through a tile the defender is
 * blocking runners from. A feed becomes a walk to the nearest open tile directly beside the healer's next step, or
 * around the defender's tile if none is open, until the player is beside the healer. A walk goes through the tile
 * around the defender that leaves the shortest way to go. If there's no way around, or the player is already on the
 * defender's tile, they stop where they are.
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

// Whether the command walks onto or through the tile. A feed's path re-aims as its healer moves, which a preview
// doesn't show. So a feed also counts if the tile is between the player and the healer's next step, unless the player
// is already beside the healer.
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
 * Returns the tile that a feed re-aims at as its healer steps away, which a preview of the feed doesn't show. It's the
 * tile directly north, south, east or west of the healer's next step that's closest to the player. Null while the
 * healer stands still.
 */
export function feedReaimTile(p: PlayerApi, { position, nextPosition }: HealerView): Tile | null {
  return sameTile(position, nextPosition) ? null : nearestBeside(p, nextPosition);
}

/**
 * Returns the tiles a feed may re-aim at for every step the healer could take, e.g. when a roaming healer picks a new
 * destination, or when it follows a runner that moves first.
 */
export function feedReaimTiles(p: PlayerApi, { position }: HealerView): Tile[] {
  const steps = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tile(position.x + dx, position.y + dy)));
  return steps.filter((at) => !sameTile(at, position) && p.game.isWalkable(at)).map((at) => nearestBeside(p, at));
}

/**
 * Returns the tile directly north, south, east or west of the given one that's closest to the player, where feeding a
 * healer there would put them.
 */
export function nearestBeside(p: PlayerApi, healerAt: Tile): Tile {
  const distance = (at: Tile) => (at.x - p.me.position.x) ** 2 + (at.y - p.me.position.y) ** 2;
  return besideOf(healerAt).reduce((best, at) => (distance(at) < distance(best) ? at : best));
}

// whether a feed re-aims across the tile as the healer steps away, e.g. over the trap
function reaimCrosses(p: PlayerApi, healer: HealerView, kept: Tile): boolean {
  const reaim = feedReaimTile(p, healer);
  return reaim !== null && (sameTile(reaim, kept) || crosses(p, [p.clicks.walk(reaim)], kept));
}

// whether the tile is inside the box that the two tiles span, or within 1 tile of it
function between(at: Tile, a: Tile, b: Tile): boolean {
  const within = (value: number, from: number, to: number) =>
    value >= Math.min(from, to) - 1 && value <= Math.max(from, to) + 1;
  return within(at.x, a.x, b.x) && within(at.y, a.y, b.y);
}

// The tile to walk to instead, which avoids every tile the defender holds and leaves the shortest way to go. For a feed
// it's beside the healer, or else around the defender's tile.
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

// how close to the east trap a defender's tile has to be for runners to pass over it, where phasing matters
const BY_THE_TRAP = 2;

/**
 * Returns the walk, or a safe replacement if it would phase the defender. While runners are left, it can't go through a
 * tile by the trap that the defender stands on or walks to. Goes through the tile around it that leaves the shortest
 * way to go, or stops the player if there isn't one. Elsewhere, e.g. at the launcher, teammates can share the
 * defender's tile.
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

// how many ticks a walk around the defender lasts before it gives up
const WALK_LIMIT = 60;

/**
 * Walks to the tile like `walkTo`, but goes around the defender while they stand on the trap food, or waits if there's
 * no way around. Stops once `done`, and gives up after 60 ticks.
 */
export function* walkOffDefender(p: PlayerApi, to: Tile, done: () => boolean = () => false): ScriptSteps {
  for (let tick = 0; tick < WALK_LIMIT && !sameTile(p.me.position, to) && !done(); tick++) {
    const command = keepOffDefender(p, p.clicks.walk(to));
    const heading = command.type === "walk" ? command.target : to;
    const onTheWay = p.me.destination !== null && sameTile(p.me.destination, heading);
    yield* onTheWay ? p.wait() : p.send(command);
    // a path to the tile that stops short of it, since the player can't reach it
    if (sameTile(heading, to) && p.me.destination === null && !sameTile(p.me.position, to)) {
      return;
    }
  }
}
