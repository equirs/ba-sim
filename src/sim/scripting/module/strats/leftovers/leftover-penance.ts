import type { EggAim, HealerView, PlayerApi, RunnerView, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { NORTH_OF_TRAP } from "../../tiles";
import { launcherTarget } from "../cannon/cannon-cues";
import { runnerTarget } from "../cannon/runner-shot";
import { healerCouldHeal } from "../cannon/stray-runner";
import { poisonEstimate } from "../penance/poison";
import { deathAfterEstimate } from "../penance/reserves";

const CANNON_RANGE = 15;
// a healer player this close is about to feed the healer, about this many foods
const FEEDING_REACH = 2;
const FOODS_COMING = 3;
// Loading or firing an egg breaks the interface that holds the main's spawn check, and the next check is 10 ticks later.
// With an egg's flight, eggs only help against penance that lives longer (measured).
export const WORTH_EGGS_TICKS = 16;

/** Returns whether any healer or runner is still to kill, which eggs help with. Fighters and rangers are the attackers'. */
export function healersOrRunnersLeft({ game }: PlayerApi): boolean {
  return game.healersKilled < game.healersTotal || game.runnersLeft > 0;
}

/**
 * Returns whether a healer in view or a runner outlives the ticks without eggs. The launcher can't reach a healer out of
 * view, while a runner comes to the trap by it.
 */
export function leftoversOutlive(p: PlayerApi, ticks: number): boolean {
  const lives = (healer: HealerView) => !healer.dying && expectedDeath(p, healer) > p.game.tick + ticks;
  const unseenRunners = p.game.runners.filter(({ deathCounted }) => !deathCounted).length < p.game.runnersLeft;
  return p.game.healers.some(lives) || unseenRunners || p.game.runners.some(strays);
}

/**
 * Returns the tick the healer or runner dies on from the eggs in flight, its poison and the foods a healer player beside
 * it is about to feed, after taking the damage. Infinity if it lives on.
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

/** Returns the living healers and stray runners a shot from the launcher can reach. */
export function leftoversInRange({ game }: PlayerApi, launcher: Tile): readonly (HealerView | RunnerView)[] {
  const healers = game.healers.filter(({ dying }) => !dying);
  const near = ({ position }: HealerView | RunnerView) => chebyshev(position, launcher) <= CANNON_RANGE;
  return [...healers, ...game.runners.filter(strays)].filter(near);
}

// a living runner that isn't on its way to the trap food
function strays({ dying, target }: RunnerView): boolean {
  return !dying && (target === null || !sameTile(target.tile, NORTH_OF_TRAP));
}

/**
 * Returns what a red from the launcher should aim at: the healer it hits if any leftover is worth the eggs, else a stray
 * runner no healer could heal, or null.
 */
export function leftoverAim(p: PlayerApi, launcher: Tile): EggAim | null {
  if (!leftoversOutlive(p, WORTH_EGGS_TICKS)) {
    return null;
  }
  const healer = launcherTarget(p, launcher);
  if (healer !== undefined && flyingDamage(healer) < healer.hitpoints) {
    return "healer";
  }
  const runner = runnerTarget(p, launcher);
  const shoots =
    runner !== null && strays(runner) && flyingDamage(runner) < runner.hitpoints && !healerCouldHeal(p, runner);
  return shoots ? "runner" : null;
}
