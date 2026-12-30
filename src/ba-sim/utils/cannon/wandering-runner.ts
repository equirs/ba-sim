import type { EggAim, EggColor, PlayerApi, RunnerView, ScriptSteps, SeenRunner, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { EAST_TRAP } from "../../tiles";
import { CANNON_RANGE, RUNNER_HUNT_RANGE } from "../../mechanics";
import { luredTo } from "../penance/healer-targets";
import { headsForTrapFood } from "../penance/runner-moves";
import { runnerTarget, ticksToSearch } from "./runner-shot";

// a runner has walked past the mainstack this long after it spawned, or found food there
const PAST_MAINSTACK_TICKS = 17;
// an unlured healer this close to a runner can retarget it
const HEALER_NEAR = 7;

/**
 * Returns whether the runner wanders instead of coming to the east trap, e.g. a last runner that finds the mainstack
 * eaten. One near a trap with charges left doesn't count, since it finds the trap food on a later search.
 */
export function wanders(p: PlayerApi, runner: RunnerView): boolean {
  const trapReady = p.game.traps.east.charges > 0 && inReachOfTrap(runner);
  const walkedIn = p.game.tick - runner.spawnedOn >= PAST_MAINSTACK_TICKS;
  return !runner.dying && walkedIn && !trapReady && !headsForTrapFood(p, runner);
}

function inReachOfTrap({ position }: RunnerView): boolean {
  return chebyshev(position, EAST_TRAP) <= RUNNER_HUNT_RANGE;
}

/** Returns whether an unlured healer is close enough to target the runner and heal it. Lured healers stay lured. */
export function healerCouldHeal(p: PlayerApi, runner: RunnerView): boolean {
  return p.game.healers.some(
    (healer) =>
      !healer.dying && chebyshev(healer.position, runner.position) <= HEALER_NEAR && luredTo(p, healer) === null,
  );
}

// whether every runner has spawned, and all others are dying or next to the trap. Players can mix up runner ids, so this
// doesn't look for the last one by id
function othersAtTrap({ game }: PlayerApi, runner: RunnerView): boolean {
  const done = (other: RunnerView) =>
    other.id === runner.id || other.dying || chebyshev(other.position, EAST_TRAP) <= 1;
  return game.runnersToSpawn === 0 && game.runners.every(done);
}

/**
 * Returns whether a red should go to the launcher's runner: it wanders, the others are dead or at the trap, and the
 * reds in flight won't kill it.
 */
export function wandererShotDue(p: PlayerApi, launcher: Tile): boolean {
  const runner = runnerTarget(p, launcher);
  if (runner === null || !othersAtTrap(p, runner) || !wanders(p, runner) || healerCouldHeal(p, runner)) {
    return false;
  }
  return runner.eggHits.reduce((sum, { damage }) => sum + damage, 0) < runner.hitpoints;
}

// assume a wanderer is still alive this long after it left the player's view
const UNSEEN_TICKS = 30;

/** Returns whether the only runner left was wandering when the player lost sight of it a moment ago. */
export function wandererOutOfView(p: PlayerApi): boolean {
  const { runnersToSpawn, runnersLeft, runnersTotal, tick, runners } = p.game;
  if (runnersToSpawn > 0 || runnersLeft !== 1 || runners.some(({ dying }) => !dying)) {
    return false;
  }
  // one last seen by the trap died there, and the player mixed up its id with another's
  const wandered = ({ seenOn, runner }: SeenRunner) =>
    tick - seenOn <= UNSEEN_TICKS && !inReachOfTrap(runner) && wanders(p, runner);
  return Array.from({ length: runnersTotal }, (_, i) => p.game.lastSeenRunner(i + 1)).some(
    (seen) => seen !== undefined && wandered(seen),
  );
}

/** Returns whether the only runner left wanders, in view or just out of it. */
export function lastRunnerWanders(p: PlayerApi): boolean {
  const living = p.game.runners.filter(({ dying }) => !dying);
  const [last] = living;
  if (last === undefined) {
    return wandererOutOfView(p);
  }
  return living.length === 1 && p.game.runnersToSpawn === 0 && wanders(p, last);
}

// a shot locks the shooter for longer than this, so it's worth waiting for the wanderer instead
const HOLD_TICKS = 2;

// whether the launcher will target a wanderer in a moment, since every other runner is about to eat the trap food
function wandererNext(p: PlayerApi, launcher: Tile): boolean {
  const living = p.game.runners.filter(({ dying }) => !dying);
  const others = living.filter((runner) => !wanders(p, runner));
  const inRange = ({ position }: RunnerView) => chebyshev(position, launcher) <= CANNON_RANGE;
  const eatsNext = (runner: RunnerView) =>
    chebyshev(runner.position, EAST_TRAP) <= 1 && ticksToSearch(runner) <= HOLD_TICKS;
  const wanderer = living.some((runner) => wanders(p, runner) && inRange(runner));
  return p.game.runnersToSpawn === 0 && wanderer && others.length > 0 && others.every(eatsNext);
}

/** What a player at the launcher does with a red, where "hold" waits for a wandering runner. */
export type RedAim = EggAim | "hold";

/** Returns what to aim a red at: a wandering last runner, else the healers, or null for nothing. */
export function redAim(p: PlayerApi, launcher: Tile): RedAim | null {
  if (wandererShotDue(p, launcher)) {
    return "runner";
  }
  if (wandererNext(p, launcher)) {
    return "hold";
  }
  return p.game.healers.some(({ dying }) => !dying) ? "healer" : null;
}

/** Shoots the egg at the aim, or waits a tick to hold it. */
export function shootAt(p: PlayerApi, launcher: Tile, egg: EggColor, aim: RedAim): ScriptSteps {
  return aim === "hold" ? p.wait() : p.shoot(launcher, egg, aim);
}
