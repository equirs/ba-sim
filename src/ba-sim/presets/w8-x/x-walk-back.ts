import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { EAST_LAUNCHER } from "../../tiles";
import { follows } from "../../utils/defender/east-relure";
import { feedUpTo } from "../../utils/healer/healers";
import { livingHealer } from "../../utils/penance/last-seen";
import { deathTickAfter, foodsToDieBy } from "../../utils/penance/reserves";
import type { XEightRestocked } from "./x-healer-restock";
import { PassedRps } from "./x-passed-rps";

export const THIRTY = 5;
export const THIRTY_SIX = 6;
export const BACK_BY = 55.8;
export const GOAL_END = waveTick(69.0);
export const LATE_END = waveTick(72.0);
export const MOST_LATE_FOODS = 5;

/** How the walk back from the restock went. */
export interface XEightWalkBack {
  /** 30s and 36s that need the full foods for a late end. */
  readonly wandering: readonly number[];
  /** Whether you're playing for 72.0, with full foods instead of a tag. */
  readonly safe: boolean;
}

// 69.0 almost never happens if you reach the dispenser this late, and trying for it costs more than playing for 72.0
const TOO_LATE = 48.6;

/**
 * Walk back from the restock. Play for 72.0 if the restock was late or a 30s or 36s is following you, otherwise 69.0.
 */
export function* walkBack(h: HealerApi, restocked: XEightRestocked, backTo: () => Tile): ScriptSteps<XEightWalkBack> {
  const safe = restocked.followers.length > 0 || restocked.arrived >= TOO_LATE - TICK / 2;
  const wandering = yield* safe ? backForSafeEnd(h, restocked, backTo) : backFromRestock(h, backTo);
  return { wandering, safe };
}

const LATE_CALL = "72+";

// Call the late end and walk back. Feed followers as they catch up, and any rps you pass. Returns the followers.
function* backForSafeEnd(
  h: HealerApi,
  { followers }: XEightRestocked,
  backTo: () => Tile,
): ScriptSteps<readonly number[]> {
  h.chat(LATE_CALL);
  const passed = new PassedRps(LATE_END, followers);
  while (!sameTile(h.me.position, backTo()) && h.time < BACK_BY - TICK / 2) {
    yield* walkBackFeeding(h, passed, backTo());
  }
  return followers;
}

// walk a tick toward the tile, or feed an rp in reach
function* walkBackFeeding(h: HealerApi, passed: PassedRps, to: Tile): ScriptSteps {
  const rp = passed.next(h);
  if (rp !== undefined) {
    yield* passed.feed(h, rp);
  } else {
    yield* sameTile(h.me.destination ?? h.me.position, to) ? h.wait() : h.startWalking(to);
  }
}

const LEAVE_WANDERER = 53.4;

/**
 * Walk back southeast of the cannon, feed rps you pass, watch for wanderers. If you see one, call the late end and feed
 * the followers.
 */
function* backFromRestock(h: HealerApi, backTo: () => Tile): ScriptSteps<number[]> {
  const back = () => sameTile(h.me.position, backTo()) || h.time >= LEAVE_WANDERER - TICK / 2;
  const passed = new PassedRps(GOAL_END);
  while (!back()) {
    if (passed.next(h) === undefined && wanderers(h).length > 0) {
      break;
    }
    yield* walkBackFeeding(h, passed, backTo());
  }
  const wandering = wanderers(h);
  if (wandering.length > 0) {
    h.chat(LATE_CALL);
    yield* feedFollowersNow(h, wandering);
    yield* h.startWalking(backTo());
  }
  return wandering;
}

// If a 30s or 36s is this far from the launcher (e.g. it followed you to the dispenser), 69.0 is out. Call 72 for
// main's cape, feed it there if it's following you, finish it after the 54s.
const FAR_OFF = 7;

// 30s and 36s far from the cannon that won't die by 69.0
function wanderers(h: HealerApi): number[] {
  return [THIRTY, THIRTY_SIX].filter((id) => {
    const healer = livingHealer(h, id);
    return (
      healer !== undefined &&
      chebyshev(healer.position, EAST_LAUNCHER) > FAR_OFF &&
      deathTickAfter(healer, 0, h.game.tick) > GOAL_END
    );
  });
}

const WANDERER_FOODS_NOW = 3;

// Feed wanderers that followed you some of their food by the dispenser, then go back for the 54s. Don't leave one
// behind to spray you, it'll wander off unfed.
function* feedFollowersNow(h: HealerApi, wandering: readonly number[]): ScriptSteps {
  for (const id of wandering) {
    const healer = livingHealer(h, id);
    if (healer !== undefined && follows(h, healer)) {
      const foods = Math.min(WANDERER_FOODS_NOW, codedFoods(h, id, MOST_LATE_FOODS, LATE_END));
      yield* feedUpTo(h, id, foods);
    }
  }
}

// fewest foods that kill it by the goal, otherwise all of them
export function codedFoods(h: HealerApi, id: number, most: number, goal = GOAL_END): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? 0 : foodsToDieBy(healer, most, h.game.tick, goal);
}
