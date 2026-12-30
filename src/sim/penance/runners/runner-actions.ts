import { foodQuality, itemName } from "../../log/target-label";
import { at, record } from "../../log/wave-log";
import { ESCAPE_ROW } from "../../arena-layout";
import type { Game } from "../../game";
import { chebyshev, sameTile, tile, type Tile } from "../../tile";
import type { Runner } from "./runner";
import { freeMovementDestination } from "./runner-movement";

// ticks from reaching the cave to leaving the arena
const ESCAPE_TICKS = 3;

/** What happened to a runner's target this tick. */
export type FoodOutcome = "lost" | "ateGood" | "ateBad" | null;

/** Starts a free movement unless the runner has food left to walk to or is dying from the trap. */
export function startFreeMovement(game: Game, runner: Runner, busy: boolean): void {
  // a runner that eats here hard crashes into a free movement
  if (!runner.trapKill && (runner.target === null || busy)) {
    const rolled = runner.freeMovements.length;
    runner.destination = freeMovementDestination(game, runner);
    const direction = runner.freeMovements[rolled] ?? "for the cave";
    record(game, runner, `heads ${direction}, to ${at(runner.destination)}`, "target");
  }
}

/**
 * Eats the target when standing on it, or drops a target that left the ground. A runner can't also move on a tick
 * with an outcome. A runner only notices its food is gone the tick after eating it.
 */
export function eatOrLoseFood(game: Game, runner: Runner): FoodOutcome {
  const target = runner.target;
  if (target === null) {
    return null;
  }
  if (!game.ground.contains(target)) {
    runner.target = null;
    record(game, runner, `finds its ${itemName(target.kind)} gone`, "item");
    return "lost";
  }
  if (!sameTile(runner.position, target.tile)) {
    return null;
  }
  game.ground.remove(target);
  record(game, runner, `eats ${foodQuality(target)}${itemName(target.kind)}`, "item");
  if (!target.good) {
    runner.say("Blughhhh.", game.ticks);
    runner.destination = tile(runner.position.x, game.layout.blughRow);
    return "ateBad";
  }
  runner.say("Chomp, chomp.", game.ticks);
  if (killsRunner(game, runner.position)) {
    runner.dying = true;
    runner.trapKill = true;
    runner.diedThisTick = true;
    record(game, runner, "is dying from the trap", "life");
  }
  return "ateGood";
}

/** Returns whether good food eaten on the tile kills the runner, which a charged trap next to it does. */
export function killsRunner(game: Game, from: Tile): boolean {
  return Object.values(game.traps).some((trap) => trap.charges > 0 && chebyshev(trap.tile, from) <= 1);
}

/** Starts the runner's escape if it stands on the cave row. Returns whether it did. */
export function escapeIfAtCave(game: Game, runner: Runner): boolean {
  if (runner.position.y !== ESCAPE_ROW) {
    return false;
  }
  runner.despawnIn = ESCAPE_TICKS;
  runner.say("Raaa!", game.ticks);
  record(game, runner, "escapes into the cave", "life");
  return true;
}
