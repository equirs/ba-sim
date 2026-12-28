import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import { NORTH_OF_TRAP, NORTH_WEST_OF_TRAP } from "../../tiles";
import { penanceStep } from "../movement/moving";

const TRAP_FOODS: readonly Tile[] = [NORTH_OF_TRAP, NORTH_WEST_OF_TRAP];
const expectedFoods = new WeakMap<PlayerApi, readonly Tile[]>();

/**
 * Tells the runner helpers where the strat's defender drops food, likeliest first. A player can't see a teammate's food,
 * so {@link runnerFood} picks from these tiles. Call it again if the plan changes, e.g. once the first runner moves.
 * Without it, the helpers expect trap food north and north-west of the east trap.
 *
 * @example
 * ```ts
 * expectFood(h, [NORTH_OF_TRAP, HENKE_MAINSTACK]);
 * ```
 *
 * @category Runners
 */
export function expectFood(p: PlayerApi, tiles: readonly Tile[]): void {
  expectedFoods.set(p, tiles);
}

/** Returns whether the runner walks to food, even if the player can't see that food. */
export function goesForFood({ target, destination }: RunnerView): boolean {
  return target !== null || destination === null;
}

/**
 * Returns the tile of the food the runner walks to, or null if it isn't going for food or the player can't tell. For
 * food the player can't see, this guesses the {@link expectFood} tile that fits the runner's steps best.
 *
 * @example
 * ```ts
 * const runner = h.game.runner(2);
 * const food = runner === undefined ? null : runnerFood(h, runner);
 * if (food !== null && sameTile(food, NORTH_OF_TRAP)) {
 *   h.note("runner 2 is going for the trap food");
 * }
 * ```
 *
 * @category Runners
 */
export function runnerFood(p: PlayerApi, { target, trail }: RunnerView): Tile | null {
  if (target !== null) {
    return target.tile;
  }
  let best: Tile | null = null;
  let mostSteps = 0;
  for (const food of expectedFoods.get(p) ?? TRAP_FOODS) {
    const steps = stepsToward(p, trail, food);
    if (steps > mostSteps) {
      best = food;
      mostSteps = steps;
    }
  }
  return best;
}

// how many of the trail's steps go straight for the food, or 0 if any goes another way. A bump can hold back a step
function stepsToward(p: PlayerApi, trail: readonly Tile[], food: Tile): number {
  let straight = 0;
  for (const [i, to] of trail.slice(1).entries()) {
    const from = trail[i]!;
    const next = penanceStep(p, from, food);
    if ((to.x !== from.x && to.x !== next.x) || (to.y !== from.y && to.y !== next.y)) {
      return 0;
    }
    straight += sameTile(to, next) ? 1 : 0;
  }
  return straight;
}

// far enough ahead for a runner to keep walking
const ONWARD_STEPS = 15;

/**
 * Returns the tile the runner seems to be walking to: the end of its free movement, its food as {@link runnerFood}
 * guesses it, or else far ahead the way it last stepped. That's its own tile if it stands still.
 *
 * @category Runners
 */
export function runnerHeading(p: PlayerApi, runner: RunnerView): Tile {
  const { destination, position, trail } = runner;
  if (destination !== null) {
    return destination;
  }
  const from = trail.at(-2) ?? position;
  const ahead = (at: number, before: number) => at + (at - before) * ONWARD_STEPS;
  return runnerFood(p, runner) ?? tile(ahead(position.x, from.x), ahead(position.y, from.y));
}
