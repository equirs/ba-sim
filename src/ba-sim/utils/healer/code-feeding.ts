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
// the least downtime worth a walk to a settle tile
const SETTLE_SLACK = 1.2;

/**
 * Returns how many of the foods the healer still needs, from the foods it ate all wave: all for one yet to spawn.
 *
 * @category Healer codes
 */
export function foodsOwed(h: HealerApi, healerId: number, foods: number): number {
  // healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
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
 * When a feed stops, and whether it walks straight at the healer, bumping runners on the way.
 *
 * @category Feeding
 */
export interface DirectFeed {
  readonly deadline: Deadline;
  readonly direct?: true;
}

// feeds around runners, or straight at the healer when direct
function feedDirectly(h: HealerApi, healerId: number, foods: number, { deadline, direct }: DirectFeed) {
  return direct === true
    ? feedUpTo(h, healerId, foods, { deadline })
    : feedAroundRunners(h, healerId, foods, { deadline });
}

/**
 * Waits off runner paths for the healer to spawn, then feeds it up to the foods. The spawn count can't tell, since it
 * counts the 6s's zombie as alive.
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
 * Waits on the tile until the time, e.g. so healers relure onto the player away from the trap, then paces the healer's
 * food like {@link landAtOrAfter}. It leaves the tile in time to reach the healer, and skips it without time to spare.
 *
 * @category Healer codes
 */
export function* settleUntil(h: HealerApi, [at, healerId]: readonly [Tile, number], seconds: number): ScriptSteps {
  const healer = () => livingHealer(h, healerId);
  const walk = () => (chebyshev(at, healer()?.position ?? h.me.position) / RUN_TILES) * TICK;
  if (seconds - h.time > walk() + SETTLE_SLACK) {
    yield* h.send(h.clicks.walk(at));
    yield* waitOffRunnerPaths(h, () => h.time >= seconds - walk() - TICK);
  }
  yield* landAtOrAfter(h, seconds, healerId);
}

/**
 * Paces so the next food lands at or after the time, as a code's (t) asks. Given the healer that gets it, the player
 * waits near that one.
 *
 * @category Healer codes
 */
export function* landAtOrAfter(h: HealerApi, seconds: number, healerId?: number | (() => number)): ScriptSteps {
  const due = () => h.time >= seconds - TICK - TICK / 2;
  yield* healerId === undefined ? waitOffRunnerPaths(h, due) : standBy(h, healerId, due);
}

/**
 * Where a feed near the player stops: by the deadline, or once the healer is out of reach.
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
