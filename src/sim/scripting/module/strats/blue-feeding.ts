import type { HealerApi, ScriptSteps } from "../core/api";
import { chebyshev } from "../core/tile";
import { feedAroundRunners, foodsEaten, isLiving, type Deadline } from "./healers";
import { waitOffRunnerPaths } from "./moving";

// W9 blue. The healer player's feeds by its code, shared by the blue and bad blue plans.

const TICK = 0.6;
// how far the player goes for a healer by default
const REACH = 4;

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
  const living = h.game.healers.filter((healer) => !healer.dying).length;
  // healers spawn in id order, so a missing id above the spawn count hasn't spawned yet
  const unspawned = healerId > h.game.healersKilled + living;
  return isLiving(h, healerId) || unspawned ? Math.max(foods - foodsEaten(h, healerId), 0) : 0;
}

/** Returns whether the living healer is within reach of the player. */
export function healerNear(h: HealerApi, healerId: number, reach = REACH): boolean {
  const healer = h.game.healers.find(({ id, dying }) => id === healerId && !dying);
  return healer !== undefined && chebyshev(healer.position, h.me.position) <= reach;
}

/**
 * Waits off runner paths for the healer to spawn, then feeds it up to the foods. The spawn count can't tell, since it
 * counts the 6s's zombie as alive.
 */
export function* feedOnceOut(h: HealerApi, healerId: number, foods: number, deadline: Deadline): ScriptSteps {
  if (foods <= 0) {
    return;
  }
  const spawned = () => h.game.healers.some(({ id }) => id === healerId);
  yield* waitOffRunnerPaths(h, () => spawned() || deadlinePassed(h, deadline));
  yield* feedAroundRunners(h, healerId, foods, { deadline });
}

/** Paces so the next food lands at or after the time, as a code's (t) asks. */
export function* landAtOrAfter(h: HealerApi, seconds: number): ScriptSteps {
  yield* waitOffRunnerPaths(h, () => h.time >= seconds - TICK - TICK / 2);
}

/** Feeds the healer while it's within reach. */
export function* feedNear(
  h: HealerApi,
  healerId: number,
  { foods, deadline, reach = REACH }: { foods: number; deadline: Deadline; reach?: number },
): ScriptSteps {
  if (foods > 0 && healerNear(h, healerId, reach)) {
    const within = () => (healerNear(h, healerId, reach) ? deadlineTime(deadline) : -Infinity);
    yield* feedAroundRunners(h, healerId, foods, { deadline: within });
  }
}
