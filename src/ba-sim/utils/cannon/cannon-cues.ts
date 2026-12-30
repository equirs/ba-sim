import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { launcherTarget } from "./launcher-target";
import { chebyshev } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { clickLandsInStall, fireWhenReady } from "./shooting";
import { livingHealer } from "../penance/last-seen";
import { followsMe, healerHeading, luredTo } from "../penance/healer-targets";
import { EAST_LAUNCHER } from "../../tiles";
import { RED_DAMAGE, SPLASH_RADIUS, eggFlightTicks } from "../../mechanics";

// reds splash in a 3 tile radius, but healers can step by 2 during the egg's flight
const SPLASH_POTENTIAL_RADIUS = 5;

// 2 rows north of the east cannon platform's north wall (y = 35)
const NORTH_WALL_APPROACH = 37;

/** Returns whether the living healer with the spawn order targets the player. */
export function healerOnMe(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && followsMe(p, healer);
}

/**
 * Returns whether the healer with the spawn order is about to reach the east cannon platform's north wall, coming from
 * its spawn. Red eggs will either splash on this healer or directly target it as it arrives.
 */
export function nearsEastCannonWall(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && healer.position.y <= NORTH_WALL_APPROACH;
}

/**
 * Returns whether a red fired now could hit or splash the healer with the spawn order, e.g. a 6s whose early death
 * would bring out the next spawn too soon.
 *
 * @category Aiming
 */
export function redMayHit(p: PlayerApi, launcher: Tile, id: number): boolean {
  const target = launcherTarget(p, launcher);
  const healer = livingHealer(p, id);
  return (
    target !== undefined &&
    healer !== undefined &&
    chebyshev(target.position, healer.position) <= SPLASH_POTENTIAL_RADIUS
  );
}

/**
 * How a shooter splits its reds: the healer some are saved for, and the healers the spare ones can hit.
 *
 * @category Shooting
 */
export interface RedPlan {
  /** The healer the saved reds are for, by spawn order. */
  readonly savedFor: number;
  /** How many reds to save for that healer. */
  readonly saved: number;
  /** Spare reds only fire while the launcher targets one of these healers. */
  readonly spareAt: readonly number[];
  /** Returns whether the saved reds can go now, e.g. as the healer they're for reaches the cannon. */
  readonly cue: () => boolean;
  /** Returns whether to hold the red outside the scroller's stall, e.g. while a teammate rezones an rp. */
  readonly hold?: () => boolean;
}

/**
 * Returns whether the scroller's stall is over. A kill after it would break the interfaces holding the wave end check
 * before the last death.
 */
export function scrollerStallOver(p: PlayerApi): boolean {
  return p.game.stallEndsOn !== null && !clickLandsInStall(p);
}

/**
 * Returns whether to fire a red now, based on the plan. Every shot during the scroller's stall is free, since the stall
 * holds the egg count. None are fired after it.
 */
export function redShotDue(p: PlayerApi, launcher: Tile, plan: RedPlan): boolean {
  const loaded = p.game.eggsLoaded("red");
  const target = launcherTarget(p, launcher);
  if (loaded === 0 || scrollerStallOver(p) || target === undefined) {
    return false;
  }
  // every red is free during the stall or once the healer they're saved for is dead
  if (clickLandsInStall(p)) {
    return true;
  }
  if (plan.hold?.() === true) {
    return false;
  }
  const savedForDead = p.game.healersOut >= plan.savedFor && livingHealer(p, plan.savedFor) === undefined;
  const mySpare = loaded - plan.saved > shootersAhead(p, launcher);
  if (savedForDead || (mySpare && plan.spareAt.includes(target.id))) {
    return true;
  }
  // Fire a saved red on its cue, and only if it hits or splashes the healer it's saved for. Otherwise, that healer ends
  // up a food short.
  return plan.cue() && reachesOnLanding(p, launcher, target, plan.savedFor);
}

// How many teammates at the launcher take a spare red before the player. Shooters go in team order, so two of them don't
// fire the same spare on one tick.
function shootersAhead(p: PlayerApi, launcher: Tile): number {
  return ROLES.flatMap((role) => p.game.players(role)).filter(
    ({ slot, position, seenOn }) =>
      slot < p.me.slot && seenOn === p.game.tick && chebyshev(position, launcher) <= BESIDE_LAUNCHER,
  ).length;
}

// whether a red fired at the target now hits the healer with the spawn order, or lands within splash of it
function reachesOnLanding(p: PlayerApi, launcher: Tile, target: HealerView, id: number): boolean {
  if (target.id === id) {
    return true;
  }
  const healer = livingHealer(p, id);
  if (healer === undefined) {
    return false;
  }
  // a red hits the tick after it lands
  const ticks = eggFlightTicks(chebyshev(launcher, target.position)) + 1;
  return chebyshev(stepsAhead(p, healer, ticks), stepsAhead(p, target, ticks)) <= SPLASH_RADIUS;
}

// the healer's tile after its coming steps toward its destination
function stepsAhead(p: PlayerApi, healer: HealerView, ticks: number): Tile {
  let at = healer.position;
  for (let i = 0; i < ticks; i++) {
    at = penanceStep(p, at, healerHeading(p, healer));
  }
  return at;
}

/**
 * Takes one tick at the launcher: opens it while reds are loaded, and fires one when the plan calls for it.
 *
 * @category Shooting
 */
export function* redStep(p: PlayerApi, launcher: Tile, plan: RedPlan): ScriptSteps {
  if (p.game.eggsLoaded("red") === 0 || !p.me.idle) {
    yield* p.wait();
  } else if (!p.me.launcherOpen) {
    yield* p.send(p.clicks.openLauncher(launcher));
  } else if (redShotDue(p, launcher, plan)) {
    yield* fireWhenReady(p, "red", "healer");
  } else {
    yield* p.wait();
  }
}

// how close a healer, or the player it follows, must be to the launcher to count as at the cannon
const AT_THE_CANNON = 3;
const BESIDE_LAUNCHER = 1;
const ROLES = ["defender", "attacker", "healer", "collector"] as const;

/**
 * Returns whether the reds will kill the healer. The healer must be at the east cannon or lured onto a player there,
 * with a teammate beside the launcher. Either the scroller's stall makes every shot free, or the loaded reds must cover
 * the healer's health, e.g. a 36s lured onto the cannon for a 51p.
 *
 * @example
 * ```ts
 * const late = d.game.healers.filter((healer) => !healer.dying && !redsWillKill(d, healer));
 * ```
 *
 * @category Aiming
 */
export function redsWillKill(p: PlayerApi, healer: HealerView): boolean {
  const near = (at: Tile, reach: number) => chebyshev(at, EAST_LAUNCHER) <= reach;
  const target = luredTo(p, healer);
  const coming = near(healer.position, AT_THE_CANNON) || (target !== null && near(target, AT_THE_CANNON));
  const shooter = ROLES.flatMap((role) => p.game.players(role)).some(
    ({ slot, position, seenOn }) => slot !== p.me.slot && seenOn === p.game.tick && near(position, BESIDE_LAUNCHER),
  );
  const reds = p.game.eggsLoaded("red");
  return coming && shooter && reds > 0 && (clickLandsInStall(p) || reds * RED_DAMAGE >= healer.hitpoints);
}
