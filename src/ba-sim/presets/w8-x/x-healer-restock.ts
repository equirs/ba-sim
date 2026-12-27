import type { HealerApi, PoisonFood, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { destroyOtherFood } from "../../utils/healer/healers";
import { toTheDispenserAround } from "../../utils/healer/one-x-healer";
import { eachTick } from "../../utils/basics/each-tick";
import { livingHealer } from "../../utils/penance/last-seen";
import { follows } from "../../utils/defender/east-relure";

/** How to restock. */
export interface XEightRestock {
  readonly call: PoisonFood;
  /** Whether to head southwest if a 30s or 36s is on you, so it can spray you and stay there (3x). */
  readonly southWest: boolean;
}

/** How the restock went. */
export interface XEightRestocked {
  readonly call: PoisonFood;
  /** When you reached the dispenser, in seconds. */
  readonly arrived: number;
  /** 30s and 36s that were following you when last seen. */
  readonly followers: readonly number[];
}

const THIRTY = 5;
const THIRTY_SIX = 6;

/** Destroy other food on the way, take 3 times and stock. Leaves a few of each food in case the call changes. */
export function* restockXEight(h: HealerApi, restock: XEightRestock): ScriptSteps<XEightRestocked> {
  const following = new Set<number>();
  const watch = () => {
    for (const id of [THIRTY, THIRTY_SIX]) {
      const healer = livingHealer(h, id);
      if (healer !== undefined) {
        following[follows(h, healer) ? "add" : "delete"](id);
      }
    }
  };
  const arrived = yield* eachTick(watch, takeFoods(h, restock));
  return { call: restock.call, arrived, followers: [...following] };
}

// 3x left click, then stock in case the call changes
const RESTOCK_TAKES = 3;

// returns when you reached the dispenser
function* takeFoods(h: HealerApi, { call, southWest }: XEightRestock): ScriptSteps<number> {
  if (southWest) {
    yield* southWestIfFollowed(h);
  }
  yield* h.startWalking(HEALER_DISPENSER);
  yield* destroyOtherFood(h);
  // go around the cannon if the 30s or 36s could follow you, otherwise it misses the reds
  yield* toTheDispenserAround(h, [THIRTY, THIRTY_SIX], Infinity);
  const arrived = h.time;
  for (let take = 0; take < RESTOCK_TAKES; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
  return arrived;
}

// ne of the cannon, then down its east side to the dispenser
const SOUTH_WEST_WAY = [tile(43, 40), tile(38, 26), tile(37, 24)];
const RUN_STEP = 2;

// Start toward (43,40), then go southwest if a 30s or 36s follows. Click each waypoint a tick before you reach the last
// one.
function* southWestIfFollowed(h: HealerApi): ScriptSteps {
  const [first, ...rest] = SOUTH_WEST_WAY;
  yield* h.startWalking(first!);
  let at = first!;
  for (const next of rest) {
    yield* h.waitUntil(() => chebyshev(h.me.position, at) <= RUN_STEP, Infinity);
    if (next === rest[0] && !followed(h)) {
      return;
    }
    yield* h.startWalking(next);
    at = next;
  }
  yield* h.waitUntil(() => chebyshev(h.me.position, at) <= RUN_STEP, Infinity);
}

function followed(h: HealerApi): boolean {
  return [THIRTY, THIRTY_SIX].some((id) => {
    const healer = livingHealer(h, id);
    return healer !== undefined && follows(h, healer);
  });
}
