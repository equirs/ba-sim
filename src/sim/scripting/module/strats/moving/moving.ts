import type { Command, HealerView, PlayerApi, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { EAST_TRAP } from "../../tiles";
import { crossesDefender, keepOffDefender, onDefendersTile } from "./phasing";
import { stepAroundRunners } from "./planning";
import { livingHealer } from "../penance/last-seen";

// how close the player gets to a healer it waits to feed
const APPROACH_RANGE = 2;
// a runner this many steps from the player's tile would walk into them soon
const BLOCK_STEPS = 4;
// a tile a runner reaches in more steps than this is clear to step to
const CLEAR_STEPS = 8;
const STEP_ASIDE_RANGE = 2;
// how many ticks of the player's coming path to check against runners' steps
const PATH_CHECK_TICKS = 3;
// ticks a guarded walk keeps trying before it gives up
const WALK_LIMIT = 30;

/**
 * Returns the tile a runner or healer steps to next toward the destination: across first, then up or down, with the
 * vertical step needing both columns clear, e.g. of a cannon platform. It ignores players, who block penance too.
 */
export function penanceStep(p: PlayerApi, at: Tile, destination: Tile): Tile {
  const open = (t: Tile) => p.game.isWalkable(t) && !p.game.blocksPenance(t);
  const dx = Math.sign(destination.x - at.x);
  const dy = Math.sign(destination.y - at.y);
  const x = dx !== 0 && open(tile(at.x + dx, at.y)) ? at.x + dx : at.x;
  const up = [tile(at.x, at.y + dy), tile(x, at.y + dy)];
  const y = dy !== 0 && up.every(open) ? at.y + dy : at.y;
  return tile(x, y);
}

/**
 * Which of a runner's step tiles a player keeps off: every one, the ones that hold the runner back a tick, or only the
 * side tile of a diagonal step. A player on the side tile doesn't hold the runner back, but it steps straight instead,
 * which shifts its path a column.
 */
export type KeepOff = "every" | "holding" | "side";

// the tiles a penance step from one tile to the next crosses, any of which a player blocks it on. A player on the start
// tile doesn't block it.
function crossedTiles(at: Tile, next: Tile, heading: Tile, keepOff: KeepOff = "every"): Tile[] {
  const dy = Math.sign(heading.y - at.y);
  const across = [tile(next.x, at.y)];
  const upOrDown = dy === 0 ? [] : [tile(at.x, at.y + dy), next];
  const diagonal = next.x !== at.x && next.y !== at.y;
  const crossed = diagonal
    ? diagonalTiles(keepOff, across, upOrDown)
    : keepOff === "side"
      ? []
      : [...across, ...upOrDown];
  return crossed.filter((t, i) => !sameTile(t, at) && crossed.findIndex((other) => sameTile(other, t)) === i);
}

/**
 * Returns whether a player standing on the tile would hold up the healer within its next steps toward the player it
 * follows, e.g. a teammate in the way of an rp following the main.
 */
export function holdsUpHealer(p: PlayerApi, { position, target }: HealerView, on: Tile, steps: number): boolean {
  if (target?.kind !== "player") {
    return false;
  }
  let at = position;
  for (let i = 0; i < steps; i++) {
    const next = penanceStep(p, at, target.position);
    if (sameTile(next, at)) {
      return false;
    }
    if (crossedTiles(at, next, target.position).some((t) => sameTile(t, on))) {
      return true;
    }
    at = next;
  }
  return false;
}

function diagonalTiles(keepOff: KeepOff, across: Tile[], upOrDown: Tile[]): Tile[] {
  switch (keepOff) {
    case "every":
      return [...across, ...upOrDown];
    case "holding":
      return upOrDown;
    case "side":
      return across;
  }
}

function tilesAround({ x, y }: Tile): Tile[] {
  return [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tile(x + dx, y + dy)));
}

// a runner with no destination, or one whose way there is blocked (e.g. an east movement against the cave wall)
function standsStill(p: PlayerApi, { position, destination }: RunnerView): boolean {
  return sameTile(position, destination) || sameTile(penanceStep(p, position, destination), position);
}

// the movement count each cycle tick searches for food with, from the sim's runner AI
const SEARCH_COUNTS: Partial<Record<number, number>> = { 2: 2, 3: 3, 4: 1, 5: 2, 6: 3 };
const CYCLE_LENGTH = 10;
// the cycle tick a runner without a target takes its free movement
const FREE_MOVEMENT_TICK = 6;

/**
 * Returns how many ticks from now a runner standing still may set off, on a food search or its free movement, or null if
 * it can't within the ticks. The movement count goes up at each cycle's start, assuming a player renders the runner.
 */
function setsOffIn({ cycleTick, movementCount }: RunnerView, within: number): number | null {
  let count = movementCount;
  for (let k = 1; k <= within; k++) {
    const tick = ((cycleTick - 1 + k) % CYCLE_LENGTH) + 1;
    if (tick === 1) {
      count = (count % 3) + 1;
    }
    if (tick === FREE_MOVEMENT_TICK || SEARCH_COUNTS[tick] === count) {
      return k;
    }
  }
  return null;
}

/**
 * Returns the tiles a runner's next steps cross toward its destination, as penance step: across first, then up or down.
 * A player on any of them blocks the runner. A runner that stops within the steps heads off in an unknown direction
 * next, so the tiles around that stop count too.
 */
function runnerStepTiles(p: PlayerApi, runner: RunnerView, steps: number, guard: RunnerGuard): Tile[] {
  const { position, destination } = runner;
  const standing = standsStill(p, runner);
  // a standing runner only matters once it can set off; a wary player also counts its steps toward the trap food
  if (standing && setsOffIn(runner, steps) === null) {
    return [];
  }
  const toTrap = (guard.wary ?? false) && standing;
  const tiles: Tile[] = toTrap ? tilesAround(position) : [];
  const heading = toTrap ? EAST_TRAP : destination;
  let at = position;
  for (let step = 0; step < steps; step++) {
    const next = penanceStep(p, at, heading);
    if (sameTile(next, at)) {
      return [...tiles, ...tilesAround(at)];
    }
    tiles.push(...crossedTiles(at, next, heading, keptOff(guard, runner)));
    at = next;
  }
  return tiles;
}

/** Which runners a player keeps out of the way of. */
export interface RunnerGuard {
  /** Also counts standing runners' steps toward the trap food, e.g. when lure food draws runners past the player. */
  readonly wary?: boolean;
  /** Leaves out runners whose way doesn't matter, e.g. ones the cannon kills at spawn. */
  readonly ignore?: (runner: RunnerView) => boolean;
  /** Which of the runner's step tiles to keep off, every one by default. */
  readonly keepOff?: (runner: RunnerView) => KeepOff;
  /**
   * Holds the player off a tile only for the tick a runner steps onto it, e.g. to follow a healer right behind a
   * runner. Otherwise the tile the player stops on stays off every tile of the runners' next steps. Feeds then also
   * check the tile they re-aim at as their healer steps away.
   */
  readonly timed?: boolean;
  /** Holds a feed while any step its healer could take would re-aim the player into a runner's way. */
  readonly anyReaim?: boolean;
  /** Walks around runners on a path planned tick by tick, instead of standing until their way clears. */
  readonly plan?: boolean;
  /** The tile a standing runner sets off toward, the east trap by default, e.g. food the defender dropped as a lure. */
  readonly lure?: (runner: RunnerView) => Tile;
}

function keptOff({ keepOff }: RunnerGuard, runner: RunnerView): KeepOff {
  return keepOff?.(runner) ?? "every";
}

// A zombie's death already counted for the spawns. It still has to die by the end check, but guarding its way kept
// the player off healers that went to heal it by the trap (user, W3 blue).
function guardedRunners(p: PlayerApi, { ignore }: RunnerGuard): RunnerView[] {
  return p.game.runners.filter((runner) => !runner.dying && !runner.deathCounted && !(ignore?.(runner) ?? false));
}

function onRunnerPath(p: PlayerApi, spot: Tile, steps: number, guard: RunnerGuard = {}): boolean {
  return guardedRunners(p, guard).some((runner) =>
    runnerStepTiles(p, runner, steps, guard).some((t) => sameTile(t, spot)),
  );
}

// the tiles a runner crosses on its nth step from now. A runner standing still counts from the tick it may set off, with
// its steps toward the trap food, which it heads for once it sees food there.
function tilesOfStep(p: PlayerApi, runner: RunnerView, n: number, guard: RunnerGuard): Tile[] {
  const { position, destination } = runner;
  const standing = standsStill(p, runner);
  const setsOff = standing ? setsOffIn(runner, n) : 1;
  if (setsOff === null) {
    return [];
  }
  const keepOff = keptOff(guard, runner);
  const lure = guard.lure?.(runner) ?? EAST_TRAP;
  const heading = standing ? lure : destination;
  let at = position;
  for (let step = 1; step <= n - setsOff + 1; step++) {
    const next = penanceStep(p, at, heading);
    if (sameTile(next, at)) {
      return crossedTiles(at, penanceStep(p, at, lure), lure, keepOff);
    }
    if (step === n - setsOff + 1) {
      return crossedTiles(at, next, heading, keepOff);
    }
    at = next;
  }
  return [];
}

// a healer this close can step next to the player, so a feed on it can land from the player's own tile
const FEED_REACH = 2;

// a player still on the tile after this tick blocks a runner's step on the tick after
function blocksStepAfterNext(p: PlayerApi, spot: Tile, guard: RunnerGuard): boolean {
  return guardedRunners(p, guard).some((runner) => tilesOfStep(p, runner, 2, guard).some((t) => sameTile(t, spot)));
}

function feedsNearby(p: PlayerApi, commands: Command[]): boolean {
  return commands.some((command) => {
    if (command.type !== "interact" || command.target.kind !== "healer") {
      return false;
    }
    const { id } = command.target;
    const healer = p.game.healer(id);
    return healer !== undefined && chebyshev(healer.position, p.me.position) <= FEED_REACH;
  });
}

/** A tile {@link wouldBlockRunner} keeps one of the player's coming landings off: the runner's step that tick after. */
export interface GuardedTile {
  readonly at: Tile;
  readonly runner: number;
  /** The landing it counts for, 0 for the next one. */
  readonly landing: number;
}

/**
 * Returns the tiles {@link wouldBlockRunner} keeps each of the player's next landings off, e.g. to draw what it avoids.
 *
 * @example
 * ```ts
 * for (const { at, runner, landing } of runnerGuardTiles(d)) {
 *   d.mark(at, `#${runner} +${landing}`, "#ff4d4d");
 * }
 * ```
 */
export function runnerGuardTiles(p: PlayerApi, guard: RunnerGuard = {}): GuardedTile[] {
  return Array.from({ length: PATH_CHECK_TICKS }, (_, landing) =>
    guardedRunners(p, guard).flatMap((runner) =>
      tilesOfStep(p, runner, landing + 2, guard).map((at) => ({ at, runner: runner.id, landing })),
    ),
  ).flat();
}

/**
 * Returns whether the player, after sending the commands, would block a runner's step within a few ticks. Runners move
 * before players, so where the player stands at the end of a tick blocks the runner's step on the next.
 */
export function wouldBlockRunner(p: PlayerApi, commands: Command[] = [], guard: RunnerGuard = {}): boolean {
  const landings = p.previewLandings(...commands).slice(0, PATH_CHECK_TICKS);
  return landings.some((spot, tick) => blockedAtLanding(p, tick, guard).some((t) => sameTile(t, spot)));
}

/**
 * Returns the tiles where a player standing at the end of the landing's tick (0 for this tick) would block a guarded
 * runner's step.
 */
export function blockedAtLanding(p: PlayerApi, landing: number, guard: RunnerGuard = {}): Tile[] {
  return guardedRunners(p, guard).flatMap((runner) =>
    stepsAfterLanding(p, runner, landing).flatMap((n) => tilesOfStep(p, runner, n, guard)),
  );
}

// The runner's step the landing can block, and the one before it while another runner stands on its target food: that
// runner eats it, so this one loses its target and stands a tick
function stepsAfterLanding(p: PlayerApi, runner: RunnerView, landing: number): number[] {
  const food = runner.target?.tile;
  const eaten =
    food !== undefined && p.game.runners.some((other) => other.id !== runner.id && sameTile(other.position, food));
  return eaten ? [landing + 1, landing + 2] : [landing + 2];
}

// The nearest tile off every runner's way for the steps, or null if none is close. With a timed guard, a tile beside
// the fed healer wins, so the player keeps feeding from where it steps.
function tileClearFor(p: PlayerApi, steps: number, guard: RunnerGuard, fed: Tile | null): Tile | null {
  const { x, y } = p.me.position;
  const around: Tile[] = [];
  for (let dx = -STEP_ASIDE_RANGE; dx <= STEP_ASIDE_RANGE; dx++) {
    for (let dy = -STEP_ASIDE_RANGE; dy <= STEP_ASIDE_RANGE; dy++) {
      const spot = tile(x + dx, y + dy);
      const penance = [...p.game.runners, ...p.game.healers].some(({ position }) => sameTile(position, spot));
      const walk = p.clicks.walk(spot);
      const offPath = guard.timed === true ? !stopsInWay(p, [walk], guard) : !onRunnerPath(p, spot, steps, guard);
      const clear = offPath && !crossesDefender(p, walk);
      if (p.game.isWalkable(spot) && !penance && clear) {
        around.push(spot);
      }
    }
  }
  const beside = (at: Tile) => guard.timed === true && fed !== null && isBeside(at, fed);
  const cost = (at: Tile) => chebyshev(at, p.me.position) - (beside(at) ? STEP_ASIDE_RANGE + 1 : 0);
  return around.sort((a, b) => cost(a) - cost(b))[0] ?? null;
}

// north, south, east or west of the tile, where a player feeds a healer from
function isBeside(at: Tile, healer: Tile): boolean {
  return Math.abs(at.x - healer.x) + Math.abs(at.y - healer.y) === 1;
}

// a tile clear of runners for long, else one clear of their next steps
function tileAside(p: PlayerApi, guard: RunnerGuard = {}, fed: Tile | null = null): Tile | null {
  return tileClearFor(p, CLEAR_STEPS, guard, fed) ?? tileClearFor(p, BLOCK_STEPS, guard, fed);
}

// the tile of the healer the commands feed, if any
function fedHealerTile(p: PlayerApi, commands: Command[]): Tile | null {
  for (const command of commands) {
    if (command.type === "interact" && command.target.kind === "healer") {
      const { id } = command.target;
      return p.game.healer(id)?.position ?? null;
    }
  }
  return null;
}

/**
 * Returns whether the player would block a runner after sending the commands: on the way, or standing where they stop
 * it for a few ticks after, e.g. while its foods land.
 */
export function blocksRunnerOnArrival(p: PlayerApi, commands: Command[], guard: RunnerGuard = {}): boolean {
  return wouldBlockRunner(p, commands, guard) || stopsInWay(p, commands, guard);
}

// whether the player, standing where the commands stop it, would block a guarded runner's step within a few ticks
function stopsInWay(p: PlayerApi, commands: Command[], guard: RunnerGuard): boolean {
  const landings = p.previewLandings(...commands);
  if (guard.timed !== true || guard.wary === true) {
    return onRunnerPath(p, landings[0] ?? p.me.position, BLOCK_STEPS, guard);
  }
  const stop = landings.at(-1) ?? p.me.position;
  // the runner's step the tick after the player arrives is the first the stop can block
  const first = landings.length + 1;
  return guardedRunners(p, guard).some((runner) =>
    Array.from({ length: BLOCK_STEPS }, (_, i) => tilesOfStep(p, runner, first + i, guard)).some((tiles) =>
      tiles.some((t) => sameTile(t, stop)),
    ),
  );
}

/**
 * Returns a walk to a clear tile when the player would stand in a runner's coming steps after the commands, or null.
 * Runners move before players, so a player standing in a runner's next step blocks it unless they leave in time.
 */
export function stepAsideFromRunners(p: PlayerApi, commands: Command[] = [], guard: RunnerGuard = {}): Command | null {
  const movesOntoPath = stopsInWay(p, commands, guard);
  const stays = !movesOntoPath && feedsNearby(p, commands) && blocksStepAfterNext(p, p.me.position, guard);
  if (!movesOntoPath && !stays) {
    return null;
  }
  const aside = tileAside(p, guard, fedHealerTile(p, commands));
  // the player's own tile is what blocks, so a walk onto it would only cancel the feed
  if (aside === null || (stays && sameTile(aside, p.me.position))) {
    return null;
  }
  return p.clicks.walk(aside);
}

/**
 * Stands still until the condition holds, stepping aside when a runner is about to walk into the player's tile. A
 * standing player blocks penance, which can split a stack the defender built. A player who ended up on the defender's
 * trap food tile stays until the defender steps off, since stepping off would phase them (user).
 */
export function* waitOffRunnerPaths(p: PlayerApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    const stepsAside = p.me.idle && !onDefendersTile(p) && onRunnerPath(p, p.me.position, BLOCK_STEPS);
    const aside = stepsAside ? tileAside(p) : null;
    yield* aside === null ? p.wait() : p.send(p.clicks.walk(aside));
  }
}

/** Walks toward the healer until it is close or the condition holds, e.g. to feed it as soon as the call changes. */
export function* approach(p: PlayerApi, healerId: number, done: () => boolean): ScriptSteps {
  const healer = () => livingHealer(p, healerId);
  while (!done()) {
    const target = healer();
    if (target === undefined || chebyshev(target.position, p.me.position) <= APPROACH_RANGE) {
      return;
    }
    yield* p.send(keepOffDefender(p, p.clicks.walk(target.position), target));
  }
}

/**
 * Walks to the tile around the defender's held tile, holding wherever the next steps would block a runner, and gives up
 * after the limit in ticks. A bumped runner takes another path, which can leave it without sight of the trap food.
 */
export function* walkOffRunnerPaths(p: PlayerApi, to: Tile, limit = WALK_LIMIT, guard: RunnerGuard = {}): ScriptSteps {
  for (let ticks = 0; ticks < limit && !sameTile(p.me.position, to); ticks++) {
    yield* stepOffRunnerPaths(p, to, guard);
  }
}

/** Takes one tick of {@link walkOffRunnerPaths}, e.g. inside a loop that also feeds healers on the way. */
export function* stepOffRunnerPaths(p: PlayerApi, to: Tile, guard: RunnerGuard = {}): ScriptSteps {
  const command = keepOffDefender(p, p.clicks.walk(to));
  const aim = command.type === "walk" ? command.target : to;
  const heading = p.me.destination !== null && sameTile(p.me.destination, aim) && !crossesDefender(p);
  const walk = heading ? [] : [command];
  if (!wouldBlockRunner(p, walk, guard)) {
    yield* p.send(...walk);
    return;
  }
  const around = guard.plan === true ? stepAroundRunners(p, { aim: to }, guard) : null;
  if (around !== null) {
    yield* p.send(around);
  } else {
    yield* heading && wouldBlockRunner(p, [], guard) ? p.send(p.clicks.walk(p.me.position)) : p.wait();
  }
}
