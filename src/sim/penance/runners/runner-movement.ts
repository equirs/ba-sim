import { at, record } from "../../log/wave-log";
import { WEST_TRAP } from "../../arena-layout";
import type { Game } from "../../game";
import { penanceStep } from "../penance-step";
import { sameTile, tile, type Tile } from "../../tile";
import type { Runner } from "./runner";

const FREE_MOVEMENT_TILES = 5;
// longer than any path across the arena
const MAX_PATH_STEPS = 64;

/** Moves the runner one tile toward its destination, if it isn't blocked. */
export function stepRunner(game: Game, runner: Runner): void {
  const next = penanceStep(game, runner.position, runner.destination);
  if (!sameTile(next, runner.position)) {
    runner.position = next;
    runner.ticksStandingStill = 0;
    record(game, runner, `moves to ${at(next)}`, "move");
  }
}

/** Returns the tiles the runner will walk to its destination if players stay where they are, up to where it gets stuck. */
export function runnerPath(game: Game, runner: Runner): Tile[] {
  const path: Tile[] = [];
  let at = runner.position;
  for (let i = 0; i < MAX_PATH_STEPS; i++) {
    const next = penanceStep(game, at, runner.destination);
    if (sameTile(next, at)) {
      break;
    }
    path.push(next);
    at = next;
  }
  return path;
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
  switch (runner.rollDirection(game.rolls)) {
    case "south":
      return tile(x, y - FREE_MOVEMENT_TILES);
    case "west":
      return tile(Math.max(x - FREE_MOVEMENT_TILES, WEST_TRAP.x - 1), y);
    case "east":
      return tile(Math.min(x + FREE_MOVEMENT_TILES, game.layout.eastLimit), y);
  }
}

// the cave paths along the south wall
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
