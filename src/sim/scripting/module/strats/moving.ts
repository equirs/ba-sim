import type { PlayerApi, RunnerView, ScriptSteps, Tile } from "../core/api";
import { chebyshev, sameTile, tile } from "../core/tile";

// how close the player gets to a healer it waits to feed
const APPROACH_RANGE = 2;
// a runner this many steps from the player's tile would walk into them soon
const BLOCK_STEPS = 4;
// a tile a runner reaches in more steps than this is clear to step to
const CLEAR_STEPS = 8;
const STEP_ASIDE_RANGE = 2;

/**
 * Returns the tile a runner or healer steps to next toward the destination: across first, then up or down, with the
 * vertical step needing both columns clear. It ignores players, who block penance too.
 */
export function penanceStep(p: PlayerApi, at: Tile, destination: Tile): Tile {
  const dx = Math.sign(destination.x - at.x);
  const dy = Math.sign(destination.y - at.y);
  const x = dx !== 0 && p.game.isWalkable(tile(at.x + dx, at.y)) ? at.x + dx : at.x;
  const up = [tile(at.x, at.y + dy), tile(x, at.y + dy)];
  const y = dy !== 0 && up.every((t) => p.game.isWalkable(t)) ? at.y + dy : at.y;
  return tile(x, y);
}

function tilesAround({ x, y }: Tile): Tile[] {
  return [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => tile(x + dx, y + dy)));
}

/**
 * Returns the tiles a runner's next steps cross toward its destination, as penance step: across first, then up or down.
 * A player on any of them blocks the runner. A runner that stops within the steps heads off in an unknown direction
 * next, so the tiles around that stop count too.
 */
function runnerStepTiles(p: PlayerApi, { position, destination }: RunnerView, steps: number): Tile[] {
  const tiles: Tile[] = [];
  let at = position;
  for (let step = 0; step < steps; step++) {
    const next = penanceStep(p, at, destination);
    if (sameTile(next, at)) {
      return [...tiles, ...tilesAround(at)];
    }
    const dy = Math.sign(destination.y - at.y);
    tiles.push(tile(next.x, at.y), ...(dy === 0 ? [] : [tile(at.x, at.y + dy), next]));
    at = next;
  }
  return tiles;
}

function onRunnerPath(p: PlayerApi, spot: Tile, steps: number): boolean {
  return p.game.runners.some(
    (runner) => !runner.dying && runnerStepTiles(p, runner, steps).some((t) => sameTile(t, spot)),
  );
}

// the nearest tile off every runner's way, or null if none is close
function tileAside(p: PlayerApi): Tile | null {
  const { x, y } = p.me.position;
  const around: Tile[] = [];
  for (let dx = -STEP_ASIDE_RANGE; dx <= STEP_ASIDE_RANGE; dx++) {
    for (let dy = -STEP_ASIDE_RANGE; dy <= STEP_ASIDE_RANGE; dy++) {
      const spot = tile(x + dx, y + dy);
      if (p.game.isWalkable(spot) && !onRunnerPath(p, spot, CLEAR_STEPS)) {
        around.push(spot);
      }
    }
  }
  return around.sort((a, b) => chebyshev(a, p.me.position) - chebyshev(b, p.me.position))[0] ?? null;
}

/**
 * Stands still until the condition holds, stepping aside when a runner is about to walk into the player's tile. A
 * standing player blocks penance, which can split a stack the defender built.
 */
export function* waitOffRunnerPaths(p: PlayerApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    const aside = p.me.idle && onRunnerPath(p, p.me.position, BLOCK_STEPS) ? tileAside(p) : null;
    yield* aside === null ? p.wait() : p.send(p.clicks.walk(aside));
  }
}

/** Walks toward the healer until it is close or the condition holds, e.g. to feed it as soon as the call changes. */
export function* approach(p: PlayerApi, healerId: number, done: () => boolean): ScriptSteps {
  const position = () => p.game.healers.find(({ id, dying }) => id === healerId && !dying)?.position;
  while (!done()) {
    const at = position();
    if (at === undefined || chebyshev(at, p.me.position) <= APPROACH_RANGE) {
      return;
    }
    yield* p.send(p.clicks.walk(at));
  }
}
