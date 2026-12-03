import type { HealerApi, ScriptSteps, Tile } from "../core/api";
import { chebyshev } from "../core/tile";
import { feedAroundRunners, feedUpTo, type Deadline } from "./healers";
import { foodsEaten, isLiving } from "./last-seen";
import { waitOffRunnerPaths } from "./moving";
import { healersOut } from "./wave-end";

// W9 blue. The healer player's feeds by its code, shared by the blue and bad blue plans.

const TICK = 0.6;
// how far the player goes for a healer by default
const REACH = 4;
const RUN_TILES = 2;
// the least downtime worth a walk to a settle tile
const SETTLE_SLACK = 1.2;

/** Returns the deadline's time in seconds. */
export function deadlineTime(deadline: Deadline): number {
  return typeof deadline === "number" ? deadline : deadline();
}

/** Returns whether the deadline passed, with half a tick of margin. */
export function deadlinePassed(h: HealerApi, deadline: Deadline): boolean {
  return h.time >= deadlineTime(deadline) - TICK / 2;
}

/** Returns how many of the foods the healer still needs, from the foods it ate all wave: all for one yet to spawn. */
export function foodsOwed(h: HealerApi, healerId: number, foods: number): number {
  // healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
  const unspawned = healerId > healersOut(h);
  return isLiving(h, healerId) || unspawned ? Math.max(foods - foodsEaten(h, healerId), 0) : 0;
}

/** Returns whether the living healer is within reach of the player. */
export function healerNear(h: HealerApi, healerId: number, reach = REACH): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer !== undefined && chebyshev(healer.position, h.me.position) <= reach;
}

type Feeding = (h: HealerApi, healerId: number, foods: number, deadline: Deadline) => ScriptSteps<number>;
const AROUND_RUNNERS: Feeding = (h, healerId, foods, deadline) => feedAroundRunners(h, healerId, foods, { deadline });

/**
 * Waits off runner paths for the healer to spawn, then feeds it up to the foods. The spawn count can't tell, since it
 * counts the 6s's zombie as alive.
 */
export function feedOnceOut(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  return onceOut(h, [healerId, foods], deadline, AROUND_RUNNERS);
}

/** Feeds like {@link feedOnceOut}, but walks straight at the healer, bumping runners on the way. */
export function feedOnSpawn(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  return onceOut(h, [healerId, foods], deadline, feedUpTo);
}

function* onceOut(
  h: HealerApi,
  [healerId, foods]: readonly [number, number],
  deadline: Deadline,
  feeding: Feeding,
): ScriptSteps {
  if (foods <= 0) {
    return;
  }
  const spawned = () => h.game.healers.some(({ id }) => id === healerId);
  yield* waitOffRunnerPaths(h, () => spawned() || deadlinePassed(h, deadline));
  yield* feeding(h, healerId, foods, deadline);
}

/**
 * Waits on the tile until the time, e.g. so healers relure onto the player away from the trap, then paces the healer's
 * food like {@link landAtOrAfter}. It leaves the tile in time to reach the healer, and skips it without time to spare.
 */
export function* settleUntil(h: HealerApi, [at, healerId]: readonly [Tile, number], seconds: number): ScriptSteps {
  const healer = () => h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  const walk = () => (chebyshev(at, healer()?.position ?? h.me.position) / RUN_TILES) * TICK;
  if (seconds - h.time > walk() + SETTLE_SLACK) {
    yield* h.send(h.clicks.walk(at));
    yield* waitOffRunnerPaths(h, () => h.time >= seconds - walk() - TICK);
  }
  yield* landAtOrAfter(h, seconds);
}

/** Paces so the next food lands at or after the time, as a code's (t) asks. */
export function* landAtOrAfter(h: HealerApi, seconds: number): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => h.time >= seconds - TICK - TICK / 2);
}

/** How many foods a feed lands, by when, and from how far the healer counts as near. */
export interface NearPlan {
  readonly foods: number;
  readonly deadline: Deadline;
  readonly reach?: number;
}

/** Feeds the healer while it's within reach. */
export function feedNear(h: HealerApi, healerId: number, plan: NearPlan): ScriptSteps {
  return near(h, healerId, plan, AROUND_RUNNERS);
}

/** Feeds like {@link feedNear}, but walks straight at the healer, bumping runners on the way. */
export function feedWithin(h: HealerApi, healerId: number, plan: NearPlan): ScriptSteps {
  return near(h, healerId, plan, feedUpTo);
}

function* near(
  h: HealerApi,
  healerId: number,
  { foods, deadline, reach = REACH }: NearPlan,
  feeding: Feeding,
): ScriptSteps {
  if (foods > 0 && healerNear(h, healerId, reach)) {
    yield* feeding(h, healerId, foods, () => (healerNear(h, healerId, reach) ? deadlineTime(deadline) : -Infinity));
  }
}
