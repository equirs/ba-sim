import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { launcherDistance } from "./launcher-distance";
import { chebyshev } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { clickLandsInStall, fireWhenReady } from "./shooting";
import { livingHealer } from "../penance/last-seen";
import { followsMe } from "../penance/healer-targets";
import { EAST_LAUNCHER } from "../../tiles";

const CANNON_RANGE = 15;
// a red's splash reach, with a tile a tick for the healers' steps during its flight
const SPLASH_REACH = 3 + 2;

// 2 rows north of the east cannon platform's north wall (y = 35)
const NORTH_WALL_APPROACH = 37;

/** Returns whether the living healer with the spawn order targets the player. */
export function healerOnMe(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && followsMe(p, healer);
}

/**
 * Returns whether the healer with the spawn order is about to reach the east cannon platform's north wall, coming from
 * its spawn. Shooting then lands a red on a healer lured to the cannon and splashes this one as it arrives.
 */
export function nearsEastCannonWall(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && healer.position.y <= NORTH_WALL_APPROACH;
}

/**
 * Returns the healer a shot from the launcher hits now: the nearest in range, from the tiles a click reads. Ties go by
 * zones and ids, which this doesn't follow.
 *
 * @category Aiming
 */
export function launcherTarget(p: PlayerApi, launcher: Tile): HealerView | undefined {
  const distance = ({ position }: HealerView) => launcherDistance(position, launcher);
  const inRange = ({ position }: HealerView) => chebyshev(position, launcher) <= CANNON_RANGE;
  return p.game.healers
    .filter((healer) => !healer.dying && inRange(healer))
    .sort((a, b) => distance(a) - distance(b))[0];
}

/**
 * Returns whether a red shot from the launcher now could hit or splash the healer with the spawn order, e.g. a 6s whose
 * early death would bring the next spawn out early.
 *
 * @category Aiming
 */
export function redMayHit(p: PlayerApi, launcher: Tile, id: number): boolean {
  const target = launcherTarget(p, launcher);
  const healer = livingHealer(p, id);
  return target !== undefined && healer !== undefined && chebyshev(target.position, healer.position) <= SPLASH_REACH;
}

/**
 * What a shooter saves its reds for, and which healers its spare reds go to.
 *
 * @category Shooting
 */
export interface RedPlan {
  /** The healer the saved reds are for, by spawn order. */
  readonly savedFor: number;
  readonly saved: number;
  /** Spare reds fire while the launcher would hit one of these. */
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
 * Returns whether a red fired now hits the plan's target. During the scroller's stall every shot is free, since the
 * stall holds the egg count, and none go after it.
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
  if (savedForDead || (loaded > plan.saved && plan.spareAt.includes(target.id))) {
    return true;
  }
  // A saved red goes on its cue, and only if it hits the healer it's saved for or splashes it as it lands. A red on
  // another healer without it would leave that healer a food short.
  return plan.cue() && reachesOnLanding(p, launcher, target, plan.savedFor);
}

// The cannon's flight time (cannon.ts flightTicks): the egg lands on the first tick after 100 + 5 * distance client
// cycles, and a red hits the tick after it lands.
const FLIGHT_CYCLES = 100;
const FLIGHT_CYCLES_PER_TILE = 5;
const CYCLES_PER_TICK = 30;
const SPLASH_RADIUS = 3;

function redHitTicks(launcher: Tile, target: Tile): number {
  const distance = chebyshev(launcher, target);
  return Math.floor((FLIGHT_CYCLES + FLIGHT_CYCLES_PER_TILE * distance) / CYCLES_PER_TICK) + 2;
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
  const ticks = redHitTicks(launcher, target.position);
  return chebyshev(stepsAhead(p, healer, ticks), stepsAhead(p, target, ticks)) <= SPLASH_RADIUS;
}

// the healer's tile after its coming steps toward its destination
function stepsAhead(p: PlayerApi, healer: HealerView, ticks: number): Tile {
  let at = healer.position;
  for (let i = 0; i < ticks; i++) {
    at = penanceStep(p, at, healer.destination);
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

const RED_DAMAGE = 3;
// how near the launcher a healer or the player it follows is to count as at the cannon
const AT_THE_CANNON = 3;
const BESIDE_LAUNCHER = 1;
const ROLES = ["defender", "attacker", "healer", "collector"] as const;

/**
 * Returns whether the reds will kill the healer. It has to be at the east cannon or lured onto a player there, with a
 * teammate beside the launcher. The scroller's stall makes every shot free, or else the reds loaded must cover its
 * health, e.g. a 36s lured onto the cannon for a 51p.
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
  const target = healer.target?.kind === "player" ? healer.target.position : null;
  const coming = near(healer.position, AT_THE_CANNON) || (target !== null && near(target, AT_THE_CANNON));
  const shooter = ROLES.flatMap((role) => p.game.players(role)).some(
    ({ slot, position, seenOn }) => slot !== p.me.slot && seenOn === p.game.tick && near(position, BESIDE_LAUNCHER),
  );
  const reds = p.game.eggsLoaded("red");
  return coming && shooter && reds > 0 && (clickLandsInStall(p) || reds * RED_DAMAGE >= healer.estimatedHitpoints);
}
