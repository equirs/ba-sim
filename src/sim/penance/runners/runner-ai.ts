import { ESCAPE_ROW } from "../../arena-layout";
import type { Game } from "../../game";
import { chebyshev, sameTile, tile, type Tile } from "../../tile";
import { CYCLE_LENGTH, type Runner } from "./runner";
import { freeMovementDestination, stepRunner } from "./runner-movement";
import { isRendered, tryTarget } from "./targeting";
import { DEATH_ANIMATION_TICKS } from "../npc-death";

// ticks from reaching the cave to leaving the arena
const ESCAPE_TICKS = 3;
// cycle starts and middles a runner spends ignoring food after eating bad food
const BLUGH_COOLDOWN = 3;
// a dying runner dies once it has stood still this long
const DEATH_STILL_TICKS = 3;
// the movement count a runner searches for food at, by cycle tick
const SEARCH_COUNTS: Partial<Record<number, number>> = { 2: 2, 3: 3, 4: 1, 5: 2, 6: 3 };

/** Advances a runner one tick through its 10-tick cycle, as the comprehensive defender guide describes it. */
export function tickRunner(game: Game, runner: Runner): void {
  runner.previousPosition = runner.position;
  if (runner.stun.holds(game.ticks)) {
    return;
  }
  runner.cycleTick = (runner.cycleTick % CYCLE_LENGTH) + 1;
  runner.ticksStandingStill++;
  if (runner.despawnIn !== null) {
    runner.despawnIn--;
    return;
  }
  if (!runner.dying) {
    act(game, runner);
  } else if (runner.cycleTick === 1 && runner.blughCooldown === 0 && isRendered(game, runner)) {
    // a dying runner still counts its free movements, which shows once a blue makes it a zombie (user's blue 3 clips)
    runner.movementCount = (runner.movementCount % 3) + 1;
  }
  if (runner.dying) {
    if (runner.ticksStandingStill >= DEATH_STILL_TICKS) {
      game.runners.kill(game, runner);
      runner.diedOn = game.ticks;
      runner.say("Urghhh!", game.ticks);
      // a runner that ate the tick it arrived dies a tick sooner, but takes a tick longer to leave
      runner.despawnIn = runner.diedThisTick ? 3 : 2;
      runner.animatesOn = game.ticks + runner.despawnIn - DEATH_ANIMATION_TICKS;
    }
    runner.diedThisTick = false;
  }
}

/** Returns whether the runner searches for food next tick, if a player is still within render distance then. */
export function searchesNextTick(game: Game, runner: Runner): boolean {
  const next = (runner.cycleTick % CYCLE_LENGTH) + 1;
  return (
    !runner.dying &&
    runner.despawnIn === null &&
    SEARCH_COUNTS[next] === runner.movementCount &&
    isRendered(game, runner)
  );
}

function act(game: Game, runner: Runner): void {
  switch (runner.cycleTick) {
    case 1:
      return startCycle(game, runner);
    case 6:
      return midCycle(game, runner);
    default:
      return targetThenEatOrMove(game, runner);
  }
}

// cycle tick 1: count another free movement, and stop if there is nothing to walk to
function startCycle(game: Game, runner: Runner): void {
  if (escapeIfAtCave(game, runner)) {
    return;
  }
  if (runner.blughCooldown > 0) {
    runner.blughCooldown--;
  } else if (isRendered(game, runner)) {
    runner.movementCount = (runner.movementCount % 3) + 1;
  }
  const busy = eatOrNoticeLoss(game, runner);
  if (runner.blughCooldown === 0 && runner.target === null) {
    runner.destination = runner.position;
  }
  if (!busy) {
    stepRunner(game, runner);
  }
}

// cycle tick 6: start a free movement unless the runner still has food to walk to
function midCycle(game: Game, runner: Runner): void {
  if (escapeIfAtCave(game, runner)) {
    return;
  }
  if (runner.blughCooldown > 0) {
    runner.blughCooldown--;
  }
  searchIfDue(game, runner);
  const busy = eatOrNoticeLoss(game, runner);
  // a runner that eats here hard crashes into a free movement, unless the food killed it
  if (runner.blughCooldown === 0 && !runner.dying && (runner.target === null || busy)) {
    runner.destination = freeMovementDestination(game, runner);
  }
  if (!busy) {
    stepRunner(game, runner);
  }
}

function targetThenEatOrMove(game: Game, runner: Runner): void {
  searchIfDue(game, runner);
  eatOrMove(game, runner);
}

function searchIfDue(game: Game, runner: Runner): void {
  if (SEARCH_COUNTS[runner.cycleTick] === runner.movementCount) {
    tryTarget(game, runner);
  }
}

function eatOrMove(game: Game, runner: Runner): void {
  if (!eatOrNoticeLoss(game, runner)) {
    stepRunner(game, runner);
  }
}

/**
 * Eats the target when standing on it, or drops a target that left the ground. Returns true if either happened,
 * since a runner can't also move that tick. A runner only notices its food is gone the tick after eating it.
 */
function eatOrNoticeLoss(game: Game, runner: Runner): boolean {
  const target = runner.target;
  if (target === null) {
    return false;
  }
  if (!game.ground.contains(target)) {
    runner.target = null;
    runner.movementCount = 0;
    return true;
  }
  if (!sameTile(runner.position, target.tile)) {
    return false;
  }
  game.ground.remove(target);
  if (target.good) {
    eatGood(game, runner);
  } else {
    eatBad(game, runner);
  }
  return true;
}

/** Returns whether good food eaten on the tile kills the runner, which a charged trap next to it does. */
export function killsRunner(game: Game, at: Tile): boolean {
  return Object.values(game.traps).some((trap) => trap.charges > 0 && chebyshev(trap.tile, at) <= 1);
}

function eatGood(game: Game, runner: Runner): void {
  runner.say("Chomp, chomp.", game.ticks);
  if (killsRunner(game, runner.position)) {
    runner.dying = true;
    runner.trapKill = true;
    runner.diedThisTick = true;
  }
}

function eatBad(game: Game, runner: Runner): void {
  runner.say("Blughhhh.", game.ticks);
  runner.blughCooldown = BLUGH_COOLDOWN;
  runner.movementCount = 0;
  // eating late in the cycle shifts the runner half a cycle out of step with the others
  if (runner.cycleTick > 5) {
    runner.cycleTick -= 5;
  }
  runner.destination = tile(runner.position.x, game.layout.blughRow);
}

function escapeIfAtCave(game: Game, runner: Runner): boolean {
  if (runner.position.y !== ESCAPE_ROW) {
    return false;
  }
  runner.despawnIn = ESCAPE_TICKS;
  runner.say("Raaa!", game.ticks);
  return true;
}
