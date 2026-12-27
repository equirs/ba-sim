import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { TICK, waveTick } from "../../core/time";
import { EAST_LAUNCHER } from "../../tiles";
import { follows } from "../../utils/defender/east-relure";
import { feedUpTo } from "../../utils/healer/healers";
import { livingHealer } from "../../utils/penance/last-seen";
import { deathAfter, foodsToDieBy } from "../../utils/penance/reserves";
import type { XEightRestocked } from "./x-healer-restock";
import { PassedRps } from "./x-passed-rps";

export const THIRTY = 5;
export const THIRTY_SIX = 6;
export const BACK_BY = 55.8;
export const GOAL_END = waveTick(69.0);
// A 30s or 36s this far off the launcher, as one that follows the player to the dispenser is, rules out 69.0. The
// player calls 72 for the main's cape, feeds a follower there, and finishes it after the 54s's spam.
const FAR_OFF = 7;
export const LATE_END = waveTick(72.0);
const LATE_CALL = "72+";
// reaching the dispenser this late leaves almost no chance of 69.0, and going for it costs more than 72.0 would
const TOO_LATE = 48.6;
const WANDERER_FOODS_NOW = 3;
const LEAVE_WANDERER = 53.4;
export const MOST_LATE_FOODS = 5;

/** How the W8 X healer came back from the restock. */
export interface XEightWalkBack {
  /** The 30s and 36s that need the late end's foods. */
  readonly wandering: readonly number[];
  /** Whether the player plays for 72.0, with full foods in place of a tag. */
  readonly safe: boolean;
}

/**
 * Walks back from the restock, for the safe 72.0 end after a late restock or with a 30s or 36s following, else for
 * 69.0.
 */
export function* walkBack(h: HealerApi, restocked: XEightRestocked, backTo: () => Tile): ScriptSteps<XEightWalkBack> {
  const safe = restocked.followers.length > 0 || restocked.arrived >= TOO_LATE - TICK / 2;
  const wandering = yield* safe ? backForSafeEnd(h, restocked, backTo) : backFromRestock(h, backTo);
  return { wandering, safe };
}

// Calls the late end and walks back, feeding the followers as they catch up and the rps it passes. Returns the followers.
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

// a tick toward the tile, or the foods of an rp in reach
function* walkBackFeeding(h: HealerApi, passed: PassedRps, to: Tile): ScriptSteps {
  const rp = passed.next(h);
  if (rp !== undefined) {
    yield* passed.feed(h, rp);
  } else {
    yield* sameTile(h.me.destination ?? h.me.position, to) ? h.wait() : h.send(h.clicks.walk(to));
  }
}

/**
 * Walks back south-east of the cannon, feeding the rps it passes and watching for wanderers, which can come into view on
 * the way. On seeing one it calls the late end and feeds the followers.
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
    yield* h.send(h.clicks.walk(backTo()));
  }
  return wandering;
}

// the 30s and 36s far off the cannon that poison won't kill by 69.0
function wanderers(h: HealerApi): number[] {
  return [THIRTY, THIRTY_SIX].filter((id) => {
    const healer = livingHealer(h, id);
    return (
      healer !== undefined &&
      chebyshev(healer.position, EAST_LAUNCHER) > FAR_OFF &&
      deathAfter(healer, 0, h.game.tick) > GOAL_END
    );
  });
}

// Feeds the wanderers that followed the player some of their foods by the dispenser, then heads back for the 54s. The
// player sees each rp through, since one left to spray it wanders off unfed.
function* feedFollowersNow(h: HealerApi, wandering: readonly number[]): ScriptSteps {
  for (const id of wandering) {
    const healer = livingHealer(h, id);
    if (healer !== undefined && follows(h, healer)) {
      const foods = Math.min(WANDERER_FOODS_NOW, codedFoods(h, id, MOST_LATE_FOODS, LATE_END));
      yield* feedUpTo(h, id, foods);
    }
  }
}

// the fewest of the code's foods that let poison kill the healer by the goal, else all of them
export function codedFoods(h: HealerApi, id: number, most: number, goal = GOAL_END): number {
  const healer = livingHealer(h, id);
  return healer === undefined ? 0 : foodsToDieBy(healer, most, h.game.tick, goal);
}
