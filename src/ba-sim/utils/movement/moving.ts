import type { Command, HealerView, PlayerApi, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile, tile } from "../../core/tile";
import { EAST_TRAP } from "../../tiles";
import { crossesDefender, keepOffDefender, onDefendersTile } from "./phasing";
import { stepAroundRunners } from "./planning";
import { RUNNER_CYCLE_TICKS, RUNNER_SEARCHES } from "../../mechanics";

// a runner this many steps from the player's tile is about to walk into them
const BLOCK_STEPS = 4;
// a tile that no runner reaches within this many steps is clear to step to
const CLEAR_STEPS = 8;
const STEP_ASIDE_RANGE = 2;
// how many ticks of the player's path to check against runners' steps
const PATH_CHECK_TICKS = 3;
// how many ticks a guarded walk lasts before it gives up
const WALK_LIMIT = 30;

/**
 * Returns the tile a runner or healer steps to next toward the destination: across first, then up or down. A vertical
 * step needs both columns clear, e.g. of a cannon platform. This ignores players, who also block penance.
 *
 * @category Phasing and blocking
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
 * Which kinds of runner bumps a player needs to avoid: all of them, ones that bump vertically on the way to the trap
 * (which pushes back its death), or those that block from the side during diagonal movement (may not push back dying
 * but can leave the runner in a different targeting zone).
 *
 * @category Avoiding runner bumps
 */
export type KeepOff = "every" | "holding" | "side";

// The tiles that a penance's step from one tile to the next crosses. A player on any of them blocks the step, except on
// the tile it starts from.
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
 * Returns whether a player standing on the tile would block one of the healer's next steps toward the player it
 * follows, e.g. a teammate in the way of an rp following the main.
 *
 * @category Phasing and blocking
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

// a runner with no destination, or whose path there is blocked, e.g. one moving east into the cave wall
function standsStill(p: PlayerApi, { position, destination }: RunnerView): boolean {
  return sameTile(position, destination) || sameTile(penanceStep(p, position, destination), position);
}

// the cycle tick that a runner without a target takes its free movement on
const FREE_MOVEMENT_TICK = 6;

/**
 * Returns how many ticks until a runner that's standing still could move, from a food search or its free movement, or
 * null if it can't within the given ticks. The movement count goes up at the start of each cycle, assuming a player
 * renders the runner.
 */
function setsOffIn({ cycleTick, movementCount }: RunnerView, within: number): number | null {
  let count = movementCount;
  for (let k = 1; k <= within; k++) {
    const tick = ((cycleTick - 1 + k) % RUNNER_CYCLE_TICKS) + 1;
    if (tick === 1) {
      count = (count % 3) + 1;
    }
    if (tick === FREE_MOVEMENT_TICK || RUNNER_SEARCHES[tick] === count) {
      return k;
    }
  }
  return null;
}

/**
 * Returns the tiles that a runner's next steps toward its destination cross. A player on any of them blocks the runner.
 * If the runner stops within those steps, its next direction is unknown, so the tiles around the stop count too.
 */
function runnerStepTiles(p: PlayerApi, runner: RunnerView, steps: number, guard: RunnerGuard): Tile[] {
  const { position, destination } = runner;
  const standing = standsStill(p, runner);
  // a standing runner only matters once it can move; a wary player also counts its steps toward the trap food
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

/**
 * Which runners a player avoids blocking, and how carefully.
 *
 * @category Avoiding runner bumps
 */
export interface RunnerGuard {
  /**
   * Whether to also count standing runners' steps toward the trap food, e.g. when lure food draws runners past the
   * player.
   */
  readonly wary?: boolean;
  /** Returns whether to ignore the runner, e.g. one that the cannon kills at spawn. */
  readonly ignore?: (runner: RunnerView) => boolean;
  /** Which of the runner's bumps to avoid, every one by default. */
  readonly keepOff?: (runner: RunnerView) => KeepOff;
  /**
   * Whether a tile is only off limits on the tick a runner steps onto it, e.g. to follow a healer right behind a
   * runner. Otherwise, the player never stops on any tile of the runners' next steps. Feeds also check the tile they
   * re-aim at as the healer steps away.
   */
  readonly timed?: boolean;
  /** Whether to hold off on a feed if any step the healer could take would re-aim the player into a runner's path. */
  readonly anyReaim?: boolean;
  /** Whether to walk around runners on a path planned tick by tick, instead of standing still until they pass. */
  readonly plan?: boolean;
  /**
   * Returns the tile that a standing runner will move toward, e.g. food the defender dropped as a lure. The east trap
   * by default.
   */
  readonly lure?: (runner: RunnerView) => Tile;
}

function keptOff({ keepOff }: RunnerGuard, runner: RunnerView): KeepOff {
  return keepOff?.(runner) ?? "every";
}

// Leaves out zombies, whose deaths already counted for the spawns. A zombie still has to die by the wave end check, but
// avoiding its path kept the player away from healers going to heal it by the trap.
function guardedRunners(p: PlayerApi, { ignore }: RunnerGuard): RunnerView[] {
  return p.game.runners.filter((runner) => !runner.dying && !runner.deathCounted && !(ignore?.(runner) ?? false));
}

function onRunnerPath(p: PlayerApi, spot: Tile, steps: number, guard: RunnerGuard = {}): boolean {
  return guardedRunners(p, guard).some((runner) =>
    runnerStepTiles(p, runner, steps, guard).some((t) => sameTile(t, spot)),
  );
}

// The tiles a runner crosses on its nth step from now. For a standing runner, steps count from the tick it could move,
// and go toward the trap food, which it targets once it sees food there.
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

// a healer this close can step next to the player, so a feed on it can land without the player moving
const FEED_REACH = 2;

// a player who's still on the tile after this tick blocks a runner's step on the next one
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

/**
 * Returns whether the player would block a runner's step within a few ticks of sending the commands. Runners move
 * before players, so the tile the player ends a tick on blocks the runner's step on the next tick.
 */
export function wouldBlockRunner(p: PlayerApi, commands: Command[] = [], guard: RunnerGuard = {}): boolean {
  const landings = p.previewLandings(...commands).slice(0, PATH_CHECK_TICKS);
  return landings.some((spot, tick) => blockedAtLanding(p, tick, guard).some((t) => sameTile(t, spot)));
}

/**
 * Returns the tiles where a player would block a guarded runner's step by ending the landing's tick there (0 for this
 * tick).
 */
export function blockedAtLanding(p: PlayerApi, landing: number, guard: RunnerGuard = {}): Tile[] {
  return guardedRunners(p, guard).flatMap((runner) =>
    stepsAfterLanding(p, runner, landing).flatMap((n) => tilesOfStep(p, runner, n, guard)),
  );
}

// The runner's step that the landing can block. Also the one before it if another runner is standing on its target
// food, since that runner eats it, and this one loses its target and stands still for a tick.
function stepsAfterLanding(p: PlayerApi, runner: RunnerView, landing: number): number[] {
  const food = runner.target?.tile;
  const eaten =
    food !== undefined && p.game.runners.some((other) => other.id !== runner.id && sameTile(other.position, food));
  return eaten ? [landing + 1, landing + 2] : [landing + 2];
}

// The nearest tile that no runner crosses for that many steps, or null if none is close. With a timed guard, a tile
// beside the fed healer is preferred, so the player can keep feeding from there.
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

// whether the tile is directly north, south, east or west of the healer, where a player can feed it from
function isBeside(at: Tile, healer: Tile): boolean {
  return Math.abs(at.x - healer.x) + Math.abs(at.y - healer.y) === 1;
}

// a tile that stays clear of runners for a while, or else one clear of their next steps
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
 * Returns whether the player would block a runner after sending the commands, either on the way or by standing where
 * they stop for a few ticks, e.g. while the foods land.
 */
export function blocksRunnerOnArrival(p: PlayerApi, commands: Command[], guard: RunnerGuard = {}): boolean {
  return wouldBlockRunner(p, commands, guard) || stopsInWay(p, commands, guard);
}

// whether the player would block a guarded runner's step within a few ticks by standing where the commands stop them
function stopsInWay(p: PlayerApi, commands: Command[], guard: RunnerGuard): boolean {
  const landings = p.previewLandings(...commands);
  if (guard.timed !== true || guard.wary === true) {
    return onRunnerPath(p, landings[0] ?? p.me.position, BLOCK_STEPS, guard);
  }
  const stop = landings.at(-1) ?? p.me.position;
  // the first step the player can block is the one on the tick after they arrive
  const first = landings.length + 1;
  return guardedRunners(p, guard).some((runner) =>
    Array.from({ length: BLOCK_STEPS }, (_, i) => tilesOfStep(p, runner, first + i, guard)).some((tiles) =>
      tiles.some((t) => sameTile(t, stop)),
    ),
  );
}

/**
 * Returns a walk to a clear tile if the player would be standing in a runner's path after the commands, or null.
 * Runners move before players, so the player has to leave a tick ahead of the runner's step.
 *
 * @category Avoiding runner bumps
 */
export function stepAsideFromRunners(p: PlayerApi, commands: Command[] = [], guard: RunnerGuard = {}): Command | null {
  const movesOntoPath = stopsInWay(p, commands, guard);
  const stays = !movesOntoPath && feedsNearby(p, commands) && blocksStepAfterNext(p, p.me.position, guard);
  if (!movesOntoPath && !stays) {
    return null;
  }
  const aside = tileAside(p, guard, fedHealerTile(p, commands));
  // the player's own tile is the one in the way, so walking onto it would only cancel the feed
  if (aside === null || (stays && sameTile(aside, p.me.position))) {
    return null;
  }
  return p.clicks.walk(aside);
}

/**
 * Stands still until `done`, stepping aside when a runner is about to walk into the player. Standing players block
 * penance, which can split up a stack the defender built. If the player is on the defender's trap food tile, they stay
 * until the defender steps off, since leaving would phase the defender.
 *
 * @category Avoiding runner bumps
 */
export function* waitOffRunnerPaths(p: PlayerApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    const stepsAside = p.me.idle && !onDefendersTile(p) && onRunnerPath(p, p.me.position, BLOCK_STEPS);
    const aside = stepsAside ? tileAside(p) : null;
    yield* aside === null ? p.wait() : p.startWalking(aside);
  }
}

/**
 * Walks to the tile, avoiding the tile the defender is holding and waiting wherever the next steps would block a
 * runner. Gives up after `limit` ticks. A bumped runner takes another path, which can put the trap food out of its
 * sight.
 *
 * @category Avoiding runner bumps
 */
export function* walkOffRunnerPaths(p: PlayerApi, to: Tile, limit = WALK_LIMIT, guard: RunnerGuard = {}): ScriptSteps {
  for (let ticks = 0; ticks < limit && !sameTile(p.me.position, to); ticks++) {
    yield* stepOffRunnerPaths(p, to, guard);
  }
}

/**
 * Takes one tick of {@link walkOffRunnerPaths}, e.g. in a loop that also feeds healers on the way.
 *
 * @category Avoiding runner bumps
 */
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
