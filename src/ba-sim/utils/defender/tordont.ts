import type { DefenderApi, PlayerApi, Role, RunnerView, ScriptSteps, Tile } from "../../core/api";
import { hideFromHealerSpawn } from "../penance/spawn-timing";
import { PERFECT_STOCK_CLICK } from "./first-stock";
import { sameTile, tile } from "../../core/tile";
import { NORTH_WEST_OF_TRAP } from "../../tiles";
import { luredOntoRole } from "../penance/healer-targets";

// the loop that the wave 10 Tordont strats stack runners in, which eat back and forth between its west and east food
const LOOP_ENTRY = tile(39, 41);
export const LOOP_WEST = tile(36, 43);
const LOOP_SOUTH = tile(40, 45);
export const LOOP_EAST = tile(39, 40);
// out of sight of the 12s healer spawn
const HIDING_TILE = tile(45, 37);

/**
 * Feeds wave 10's first runner on the trap and lays the loop that stacks the others. The last food lands on the loop's
 * east tile as the defender walks on to `next`.
 *
 * @example
 * ```ts
 * yield* stackInLoop(d, tile(37, 43));
 * yield* d.dropOnArrival(1, tile(38, 41));
 * ```
 *
 * @category Trap and multikills
 */
export function* stackInLoop(d: DefenderApi, next: Tile): ScriptSteps {
  yield* d.waitUntilTime(PERFECT_STOCK_CLICK);
  yield* d.stock();
  yield* d.startWalking(NORTH_WEST_OF_TRAP);
  yield* d.dropOnArrival(1, HIDING_TILE);
  yield* hideFromHealerSpawn(d, 12.0);
  // this also lands the loop's first food just after runner 1 searches on tick 23, so it doesn't see the loop
  yield* d.startWalking(LOOP_ENTRY);
  yield* d.dropOnArrival(1);
  yield* d.startWalking(LOOP_WEST);
  yield* d.dropOnArrival(1);
  yield* d.walkTo(LOOP_SOUTH);
  // runner 1 must head for the trap food and runner 2 for this food
  yield* d.waitUntil(() => targetsTile(d.game.runner(1), NORTH_WEST_OF_TRAP));
  if (targetsTile(d.game.runner(2), NORTH_WEST_OF_TRAP)) {
    d.note("runner 2 targeted the trap food");
  }
  yield* d.drop(1);
  if (wentWestTwice(d.game.runner(1))) {
    // its path to the trap food crosses the loop's east food, and a bump splits the stack
    yield* d.walkTo(tile(LOOP_EAST.x + 1, LOOP_EAST.y + 1));
    yield* d.waitUntil(() => (d.game.runner(1)?.position.x ?? Infinity) >= LOOP_EAST.x);
  }
  yield* d.startWalking(LOOP_EAST);
  yield* d.dropOnArrival(1, next);
}

/**
 * Returns whether the runner walks to food on the tile.
 *
 * @example
 * ```ts
 * yield* d.waitUntil(() => targetsTile(d.game.runner(1), NORTH_WEST_OF_TRAP));
 * ```
 *
 * @category Runners
 */
export function targetsTile(runner: RunnerView | undefined, at: Tile): boolean {
  const target = runner?.target;
  return target !== undefined && target !== null && sameTile(target.tile, at);
}

function wentWestTwice(runner: RunnerView | undefined): boolean {
  const [first, second] = runner?.freeMovements ?? [];
  return first === "west" && second === "west";
}

// healers from this spawn order on are the ones the wave 10 strats bring to the cannon (the 42s, 48s and 60s if on
// time)
const FIRST_RESERVE = 5;

/**
 * Returns whether a reserve healer, which the wave 10 strats bring to the cannon, follows the player in the role. That
 * player would lose it by leaving to lure another.
 *
 * @example
 * ```ts
 * if (!reserveFollows(d, "defender")) {
 *   yield* d.walkTo(tile(30, 32));
 * }
 * ```
 */
export function reserveFollows(p: PlayerApi, role: Role): boolean {
  return p.game.healers.some((healer) => healer.id >= FIRST_RESERVE && !healer.dying && luredOntoRole(p, healer, role));
}
