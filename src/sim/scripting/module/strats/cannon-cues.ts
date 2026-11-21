import type { HealerView, PlayerApi, ScriptSteps, Tile } from "../core/api";
import { sameTile } from "../core/tile";
import { clickLandsInStall, fireWhenReady } from "./shooting";

const CANNON_RANGE = 15;

// 2 rows north of the east cannon platform's north wall (y = 35)
const NORTH_WALL_APPROACH = 37;

/** Returns the living healer with the spawn order, if any. */
export function livingHealer(p: PlayerApi, id: number): HealerView | undefined {
  return p.game.healers.find((healer) => healer.id === id && !healer.dying);
}

/** Returns whether the living healer with the spawn order targets the player. */
export function healerOnMe(p: PlayerApi, id: number): boolean {
  const target = livingHealer(p, id)?.target;
  return target?.kind === "player" && sameTile(target.position, p.me.position);
}

/**
 * Returns whether the healer with the spawn order is about to reach the east cannon platform's north wall, coming from
 * its spawn. Shooting then lands a red on a healer lured to the cannon and splashes this one as it arrives (user).
 */
export function nearsEastCannonWall(p: PlayerApi, id: number): boolean {
  const healer = livingHealer(p, id);
  return healer !== undefined && healer.position.y <= NORTH_WALL_APPROACH;
}

/**
 * Returns the healer a shot from the launcher hits now: the nearest in range, from the tiles a click reads. Ties go by
 * zones and ids, which this doesn't follow.
 */
export function launcherTarget(p: PlayerApi, launcher: Tile): HealerView | undefined {
  const distance = ({ position }: HealerView) => Math.hypot(position.x - launcher.x, position.y - launcher.y);
  const inRange = ({ position }: HealerView) =>
    Math.max(Math.abs(position.x - launcher.x), Math.abs(position.y - launcher.y)) <= CANNON_RANGE;
  return p.game.healers
    .filter((healer) => !healer.dying && inRange(healer))
    .sort((a, b) => distance(a) - distance(b))[0];
}

/** What a shooter saves its reds for, and which healers its spare reds go to. */
export interface RedPlan {
  /** The healer the saved reds are for, by spawn order. */
  readonly savedFor: number;
  readonly saved: number;
  /** Spare reds fire while the launcher would hit one of these. */
  readonly spareAt: readonly number[];
  /** Returns whether the saved reds can go now, e.g. as the healer they're for reaches the cannon. */
  readonly cue: () => boolean;
}

/**
 * Returns whether the scroller's stall is over. A kill after it would break the interfaces holding the wave end check
 * before the last death.
 */
export function scrollerStallOver(p: PlayerApi): boolean {
  return p.game.stallEndsOn !== null && !clickLandsInStall(p);
}

/**
 * Returns whether a red fired now goes where the plan wants it. During the scroller's stall every shot is free, since the
 * stall holds the egg count, and none go after it.
 */
export function redShotDue(p: PlayerApi, launcher: Tile, plan: RedPlan): boolean {
  const loaded = p.game.eggsLoaded("red");
  if (loaded === 0 || scrollerStallOver(p)) {
    return false;
  }
  if (clickLandsInStall(p) || livingHealer(p, plan.savedFor) === undefined || plan.cue()) {
    return launcherTarget(p, launcher) !== undefined;
  }
  const target = launcherTarget(p, launcher)?.id;
  return loaded > plan.saved && target !== undefined && plan.spareAt.includes(target);
}

/** Takes one tick at the launcher: opens it while reds are loaded, and fires one when the plan wants it. */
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
