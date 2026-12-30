import { record } from "../../log/wave-log";
import type { Game } from "../../game";
import type { Runner } from "./runner";
import { stepRunner } from "./runner-movement";
import { eatOrLoseFood, escapeIfAtCave, startFreeMovement } from "./runner-actions";
import type { RunnerTimers } from "./runner-timers";
import { isRendered, tryTarget } from "./targeting";
import { DEATH_ANIMATION_TICKS, deathAnimationTick } from "../npc-death";

// a runner dying from the trap dies once it has stood still this long
const DEATH_STILL_TICKS = 3;

/**
 * Advances a runner one tick by its core and hunt timers. Within a tick, the hunt timer goes first, since a
 * runner hunts on the tick its hunt state ends but not on the tick it starts.
 */
export function tickRunner(game: Game, runner: Runner): void {
  runner.previousPosition = runner.position;
  if (runner.regenerate(game.ticks)) {
    record(game, runner, "regenerates 1 HP", "combat");
  }
  if (runner.stun.holds(game.ticks)) {
    return;
  }
  runner.ticksStandingStill++;
  const { timers } = runner;
  if (runner.despawnIn !== null) {
    runner.despawnIn--;
    // a leaving runner's timers only count, which a blue egg's setback undoes
    timers.shift(1);
  } else if (runner.dying && !runner.actsBeforeDeath(game.ticks)) {
    idle(game, runner, timers);
  } else if (!runner.dying && timers.coreRunsNextTick && escapeIfAtCave(game, runner)) {
    timers.shift(1);
  } else {
    act(game, runner, timers);
  }
  if (runner.dying && runner.despawnIn === null) {
    tickDeath(game, runner);
  }
}

/** Returns whether the runner hunts for food next tick, if a player is still within render distance then. */
export function searchesNextTick(game: Game, runner: Runner): boolean {
  if (runner.dying || runner.despawnIn !== null || !isRendered(game, runner)) {
    return false;
  }
  return runner.timers.huntsNextTick;
}

// the hunt timer pauses while no player renders the runner, and the core timer runs on
function advanceHunt(game: Game, runner: Runner, timers: RunnerTimers): boolean {
  return isRendered(game, runner) && timers.advanceHunt();
}

function act(game: Game, runner: Runner, timers: RunnerTimers): void {
  const runsCore = timers.advanceCore();
  if (advanceHunt(game, runner, timers)) {
    tryTarget(game, runner);
  }
  if (runsCore) {
    timers.runCore();
  }
  const outcome = eatOrLoseFood(game, runner);
  if (outcome === "lost") {
    timers.stopHunt();
    game.cannon.greenPoison.cure(runner);
  } else if (outcome === "ateBad") {
    timers.blugh();
  }
  const busy = outcome !== null;
  if (runsCore && timers.npcInt === 0 && runner.target === null) {
    runner.destination = runner.position;
  } else if (runsCore && timers.npcInt === 1) {
    startFreeMovement(game, runner, busy);
  }
  if (!busy) {
    stepRunner(game, runner);
  }
}

// a dying runner keeps its timers going without acting, which shows once a blue makes it a zombie
function idle(game: Game, runner: Runner, timers: RunnerTimers): void {
  const runsCore = timers.advanceCore();
  advanceHunt(game, runner, timers);
  if (runsCore) {
    timers.runCore();
  }
}

function tickDeath(game: Game, runner: Runner): void {
  if (runner.trapKill) {
    tickTrapDeath(game, runner);
  } else if (!runner.actsBeforeDeath(game.ticks)) {
    dieFromEggs(game, runner);
  }
}

function tickTrapDeath(game: Game, runner: Runner): void {
  if (runner.ticksStandingStill >= DEATH_STILL_TICKS) {
    runner.say("Urghhh!", game.ticks);
    // a runner that ate the tick it arrived dies a tick sooner, but takes a tick longer to leave
    die(game, runner, runner.diedThisTick ? 1 : 0);
  }
  runner.diedThisTick = false;
}

// counts the kill at once, though its death animation waits until it has stood still
function dieFromEggs(game: Game, runner: Runner): void {
  const now = game.ticks;
  die(game, runner, deathAnimationTick(now, now - runner.ticksStandingStill) - now);
}

function die(game: Game, runner: Runner, animatesIn: number): void {
  game.runners.kill(game, runner);
  runner.diedOn = game.ticks;
  runner.animatesOn = game.ticks + animatesIn;
  runner.despawnIn = animatesIn + DEATH_ANIMATION_TICKS;
  record(game, runner, "dies", "life");
}
