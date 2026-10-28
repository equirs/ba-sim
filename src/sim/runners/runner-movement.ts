import { EAST_TRAP, PENANCE_BLOCKED, WEST_TRAP } from "../arena-layout";
import type { Game } from "../game";
import { sameTile, tile, type Tile } from "../tile";
import type { Runner } from "./runner";

const FREE_MOVEMENT_TILES = 5;
// longer than any path across the arena
const MAX_PATH_STEPS = 64;

/** Moves the runner one tile toward its destination, if it isn't blocked. */
export function stepRunner(game: Game, runner: Runner): void {
  const next = nextStep(game, runner.position, runner.destination);
  if (!sameTile(next, runner.position)) {
    runner.position = next;
    runner.ticksStandingStill = 0;
  }
}

/** Returns the tiles the runner will walk to its destination if players stay where they are, up to where it gets stuck. */
export function runnerPath(game: Game, runner: Runner): Tile[] {
  const path: Tile[] = [];
  let at = runner.position;
  for (let i = 0; i < MAX_PATH_STEPS; i++) {
    const next = nextStep(game, at, runner.destination);
    if (sameTile(next, at)) {
      break;
    }
    path.push(next);
    at = next;
  }
  return path;
}

/**
 * Returns the tile one step toward the destination: across first, then up or down. The vertical step needs both the
 * starting column and the new column clear, so it can't cut a corner. Standing players block runners.
 */
function nextStep(game: Game, start: Tile, destination: Tile): Tile {
  const dx = Math.sign(destination.x - start.x);
  const dy = Math.sign(destination.y - start.y);
  let x = start.x;
  if (dx !== 0 && isOpen(game, tile(x + dx, start.y)) && game.map.canStep(start, dx, 0)) {
    x += dx;
  }
  let y = start.y;
  if (dy !== 0 && canStepVertically(game, [start, tile(x, start.y)], dy)) {
    y += dy;
  }
  return tile(x, y);
}

function isPlayerOn(game: Game, t: Tile): boolean {
  return game.participants.some(({ player }) => sameTile(player.position, t));
}

function canStepVertically(game: Game, from: readonly Tile[], dy: number): boolean {
  return from.every((t) => isOpen(game, tile(t.x, t.y + dy)) && game.map.canStep(t, 0, dy));
}

function isOpen(game: Game, t: Tile): boolean {
  return !isPlayerOn(game, t) && !PENANCE_BLOCKED.some((blocked) => sameTile(blocked, t));
}

/**
 * Returns where a runner's free movement ends. Near the south wall a runner heads for the cave instead of rolling
 * a direction, and it never wanders past the trap columns.
 */
export function freeMovementDestination(game: Game, runner: Runner): Tile {
  const toCave = caveApproach(runner.position);
  if (toCave !== null) {
    return toCave;
  }
  const { x, y } = runner.position;
  switch (runner.rollDirection(game.rng)) {
    case "south":
      return tile(x, y - FREE_MOVEMENT_TILES);
    case "west":
      return tile(Math.max(x - FREE_MOVEMENT_TILES, WEST_TRAP.x - 1), y);
    case "east":
      return tile(Math.min(x + FREE_MOVEMENT_TILES, EAST_TRAP.x), y);
  }
}

// the cave paths along the south wall of waves 1-9, from BaSim
function caveApproach({ x, y }: Tile): Tile | null {
  if (x <= 27) {
    if (y === 16 || y === 17) {
      return tile(30, 16);
    }
    return x === 25 && y === 15 ? tile(26, 16) : null;
  }
  if (x <= 32) {
    return y <= 16 ? tile(30, 14) : null;
  }
  return y === 15 || y === 16 ? tile(31, 16) : null;
}
