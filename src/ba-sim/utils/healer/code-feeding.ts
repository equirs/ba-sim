import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { deadlinePassed, deadlineTime, feedAroundRunners, feedUpTo, type Deadline } from "./healers";
import { distanceTo, foodsEaten, isLiving, livingHealer } from "../penance/last-seen";
import { waitOffRunnerPaths } from "../movement/moving";
import { standBy } from "./standing-by";
import { TICK } from "../../core/time";

// W9 blue. The healer player's feeds by its code, shared by the blue and bad blue plans.

// how far the player goes for a healer by default
const REACH = 4;
const RUN_TILES = 2;
// the least downtime worth walking to a settle tile for
const SETTLE_SLACK = 1.2;

/**
 * Returns how many of the foods the healer still needs, counting everything it's eaten this wave. A healer that hasn't
 * spawned yet needs all of them.
 *
 * @category Healer codes
 */
export function foodsOwed(h: HealerApi, healerId: number, foods: number): number {
  // healers spawn in id order, so an id above the spawn count hasn't spawned yet
  const unspawned = healerId > h.game.healersOut;
  return isLiving(h, healerId) || unspawned ? Math.max(foods - foodsEaten(h, healerId), 0) : 0;
}

/**
 * Returns whether the living healer is within reach of the player.
 *
 * @category Finding penance
 */
export function healerNear(h: HealerApi, healerId: number, reach = REACH): boolean {
  return distanceTo(h, healerId) <= reach;
}

/**
 * How a feed walks to the healer, and when it stops.
 *
 * @category Feeding
 */
export interface DirectFeed {
  readonly deadline: Deadline;
  /** Whether to walk straight at the healer, even if that bumps runners. */
  readonly direct?: true;
}

// feeds around runners, or straight at the healer when direct
function feedDirectly(h: HealerApi, healerId: number, foods: number, { deadline, direct }: DirectFeed) {
  return direct === true
    ? feedUpTo(h, healerId, foods, { deadline })
    : feedAroundRunners(h, healerId, foods, { deadline });
}

/**
 * Stays out of runners' way until the healer spawns, then feeds it until it has eaten `foods`. The spawn count can't
 * show the spawn, since it counts the 6s's zombie as alive.
 *
 * @category Fresh spawns
 */
export function* feedOnceOut(h: HealerApi, healerId: number, foods: number, feed: DirectFeed): ScriptSteps {
  if (foods <= 0) {
    return;
  }
  const spawned = () => h.game.healer(healerId) !== undefined;
  yield* standBy(h, healerId, () => spawned() || deadlinePassed(h, feed.deadline));
  yield* feedDirectly(h, healerId, foods, feed);
}

/**
 * Waits on the tile until the time, e.g. so healers relure onto the player away from the trap, then times the healer's
 * food like {@link landAtOrAfter}. Leaves the tile in time to reach the healer, or skips it if there isn't enough time.
 *
 * @category Healer codes
 */
export function* settleUntil(
  h: HealerApi,
  seconds: number,
  { at, healerId }: { readonly at: Tile; readonly healerId: number },
): ScriptSteps {
  const healer = () => livingHealer(h, healerId);
  const walk = () => (chebyshev(at, healer()?.position ?? h.me.position) / RUN_TILES) * TICK;
  if (seconds - h.time > walk() + SETTLE_SLACK) {
    yield* h.startWalking(at);
    yield* waitOffRunnerPaths(h, () => h.time >= seconds - walk() - TICK);
  }
  yield* landAtOrAfter(h, seconds, healerId);
}

/**
 * Waits so that the next food lands at or after the time, for a code's (t). If given the healer that gets it, the
 * player waits nearby.
 *
 * @category Healer codes
 */
export function* landAtOrAfter(h: HealerApi, seconds: number, healerId?: number | (() => number)): ScriptSteps {
  const due = () => h.time >= seconds - TICK - TICK / 2;
  yield* healerId === undefined ? waitOffRunnerPaths(h, due) : standBy(h, healerId, due);
}

/**
 * When a feed near the player stops: at the deadline, or once the healer is out of reach.
 *
 * @category Feeding
 */
export interface NearPlan extends DirectFeed {
  readonly reach?: number;
}

/**
 * Feeds the healer while it's within reach.
 *
 * @category Feeding
 */
export function* feedNear(h: HealerApi, healerId: number, foods: number, plan: NearPlan): ScriptSteps {
  const { deadline, reach = REACH } = plan;
  if (foods > 0 && healerNear(h, healerId, reach)) {
    const near = () => (healerNear(h, healerId, reach) ? deadlineTime(deadline) : -Infinity);
    yield* feedDirectly(h, healerId, foods, { ...plan, deadline: near });
  }
}
