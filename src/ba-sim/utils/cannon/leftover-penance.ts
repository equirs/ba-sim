import type { EggAim, HealerView, PlayerApi, RunnerView, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { calledRunnerUnseen } from "../calls/late-runner";
import { launcherTarget } from "./launcher-target";
import { runnerTarget } from "./runner-shot";
import { healerCouldHeal, wandererOutOfView, wandererShotDue } from "./wandering-runner";
import { poisonEstimate } from "../penance/poison";
import { headsForTrapFood } from "../penance/runner-moves";
import { deathAfterEstimate } from "../penance/reserves";
import { CANNON_RANGE } from "../../mechanics";

// the longest an egg can fly, at 10 tiles or more
export const LONGEST_FLIGHT_TICKS = 6;
// a healer player this close is about to feed the healer, with roughly this many foods coming
const FEEDING_REACH = 2;
const FOODS_COMING = 3;
// Loading an egg breaks the interface holding the main's spawn check, and the next check is 10 ticks later. Counting
// the egg's flight, more eggs only help against penance that live longer than this.
export const WORTH_EGGS_TICKS = 16;

/**
 * Returns whether any healers or runners are left to kill, which eggs can help with. Fighters and rangers are left to
 * the attackers.
 */
export function healersOrRunnersLeft({ game }: PlayerApi): boolean {
  return game.healersKilled < game.healersTotal || game.runnersLeft > 0;
}

/**
 * Returns whether a healer in view or a runner would outlive the given ticks without more eggs. Healers out of view
 * don't count, since the launcher can't reach them. Runners out of view only count if the defender called them or they
 * just wandered off, since the player may have missed their death.
 */
export function leftoversOutlive(p: PlayerApi, ticks: number): boolean {
  const lives = (healer: HealerView) => !healer.dying && expectedDeath(p, healer) > p.game.tick + ticks;
  const unseen = calledRunnerUnseen(p) || wandererOutOfView(p);
  return p.game.healers.some(lives) || unseen || p.game.runners.some((runner) => strays(p, runner));
}

/**
 * Returns the tick the healer or runner dies on after taking the damage, or Infinity if it survives. Counts eggs in
 * flight, poison, and the foods a healer player beside it is about to feed.
 */
export function expectedDeath(p: PlayerApi, penance: HealerView | RunnerView, damage = 0): number {
  const hitpoints = penance.hitpoints - damage - flyingDamage(penance);
  if (hitpoints <= 0) {
    return p.game.tick + 1;
  }
  if (!("foodsEaten" in penance)) {
    return Infinity;
  }
  const [feeder] = p.game.players("healer");
  const fed = feeder !== undefined && chebyshev(feeder.position, penance.position) <= FEEDING_REACH;
  return deathAfterEstimate({ ...poisonEstimate(penance), hitpoints }, fed ? FOODS_COMING : 0, p.game.tick);
}

function flyingDamage({ eggHits }: HealerView | RunnerView): number {
  return eggHits.reduce((sum, { damage }) => sum + damage, 0);
}

/** Returns the hitpoints left on the healers and runners in view that are still alive. */
export function leftoverHitpoints({ game }: PlayerApi): number {
  return [...game.healers, ...game.runners]
    .filter(({ dying }) => !dying)
    .reduce((sum, { hitpoints }) => sum + hitpoints, 0);
}

/** Returns the living healers and stray runners in the launcher's range. */
export function leftoversInRange(p: PlayerApi, launcher: Tile): readonly (HealerView | RunnerView)[] {
  const { game } = p;
  const healers = game.healers.filter(({ dying }) => !dying);
  const near = ({ position }: HealerView | RunnerView) => chebyshev(position, launcher) <= CANNON_RANGE;
  return [...healers, ...game.runners.filter((runner) => strays(p, runner))].filter(near);
}

// a living runner that isn't on its way to the trap food
function strays(p: PlayerApi, runner: RunnerView): boolean {
  return !runner.dying && !headsForTrapFood(p, runner);
}

/**
 * Returns what to aim a red from the launcher at, or null for nothing. A wandering runner comes first, then the healer
 * it would hit if any leftover outlives the egg's flight, then a stray runner that no healer could heal.
 */
export function leftoverAim(p: PlayerApi, launcher: Tile): EggAim | null {
  if (!leftoversOutlive(p, LONGEST_FLIGHT_TICKS)) {
    return null;
  }
  if (wandererShotDue(p, launcher)) {
    return "runner";
  }
  const healer = launcherTarget(p, launcher);
  if (healer !== undefined && flyingDamage(healer) < healer.hitpoints) {
    return "healer";
  }
  const runner = runnerTarget(p, launcher);
  const shoots =
    runner !== null && strays(p, runner) && flyingDamage(runner) < runner.hitpoints && !healerCouldHeal(p, runner);
  return shoots ? "runner" : null;
}
