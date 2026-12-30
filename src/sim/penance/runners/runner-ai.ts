import { record } from "../../log/wave-log";
import type { Game } from "../../game";
import type { Runner } from "./runner";
import { stepRunner } from "./runner-movement";
import { eatOrLoseFood, escapeIfAtCave, startFreeMovement } from "./runner-actions";
import type { RunnerTimers } from "./runner-timers";
import { isRendered, tryTarget } from "./targeting";
import { DEATH_ANIMATION_TICKS } from "../npc-death";

// a dying runner dies once it has stood still this long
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
  } else if (runner.dying) {
    idle(game, runner, timers);
  } else if (timers.coreRunsNextTick && escapeIfAtCave(game, runner)) {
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
  if (runner.ticksStandingStill >= DEATH_STILL_TICKS) {
    game.runners.kill(game, runner);
    runner.diedOn = game.ticks;
    runner.say("Urghhh!", game.ticks);
    record(game, runner, "dies", "life");
    // a runner that ate the tick it arrived dies a tick sooner, but takes a tick longer to leave
    runner.despawnIn = runner.diedThisTick ? 3 : 2;
    runner.animatesOn = game.ticks + runner.despawnIn - DEATH_ANIMATION_TICKS;
  }
  runner.diedThisTick = false;
}
