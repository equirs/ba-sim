import type { HealerApi, PoisonFood, ScriptSteps } from "../../core/api";
import { chebyshev, tile } from "../../core/tile";
import { HEALER_DISPENSER } from "../../tiles";
import { destroyOtherFood } from "../healer/healers";
import { toTheDispenserAround } from "../healer/one-x-healer";
import { eachTick } from "../each-tick";
import { livingHealer } from "../penance/last-seen";
import { follows } from "../defender/east-relure";

const THIRTY = 5;
const THIRTY_SIX = 6;
// the restock's takes of the call, then a Stock-Up for a mix in case the call changes (user's "3x left click")
const RESTOCK_TAKES = 3;
// north-east of the cannon, then down its east side toward the dispenser (user's recording)
const SOUTH_WEST_WAY = [tile(43, 40), tile(38, 26), tile(37, 24)];
const RUN_STEP = 2;

/** The W8 X healer's restock. */
export interface XEightRestock {
  /** The call to take. */
  readonly call: PoisonFood;
  /**
   * Whether the player starts south-west when a 30s or 36s follows, which lets it spray the player and stay (3x code,
   * user's recording).
   */
  readonly southWest: boolean;
}

/** What the W8 X healer knows after the restock. */
export interface XEightRestocked {
  /** The call taken. */
  readonly call: PoisonFood;
  /** When the player reached the dispenser, in wave seconds. */
  readonly arrived: number;
  /** The 30s and 36s that followed the player when last seen. */
  readonly followers: readonly number[];
}

/**
 * Restocks: destroys other food on the way, takes the call 3 times and stocks up, which leaves a few of each food in case
 * the call changes (user).
 */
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

// returns when the player reached the dispenser
function* takeFoods(h: HealerApi, { call, southWest }: XEightRestock): ScriptSteps<number> {
  if (southWest) {
    yield* southWestIfFollowed(h);
  }
  yield* h.send(h.clicks.walk(HEALER_DISPENSER));
  yield* destroyOtherFood(h);
  // around the cannon once the 30s or 36s could follow, or it misses the reds
  yield* toTheDispenserAround(h, [THIRTY, THIRTY_SIX], Infinity);
  const arrived = h.time;
  for (let take = 0; take < RESTOCK_TAKES; take++) {
    yield* h.takePoison(call);
  }
  yield* h.stockPoison();
  return arrived;
}

// Starts toward (43,40), then on south-west if a 30s or 36s follows, each click a tick before the player reaches the
// waypoint before
function* southWestIfFollowed(h: HealerApi): ScriptSteps {
  const [first, ...rest] = SOUTH_WEST_WAY;
  yield* h.send(h.clicks.walk(first!));
  let at = first!;
  for (const next of rest) {
    yield* h.waitUntil(() => chebyshev(h.me.position, at) <= RUN_STEP, Infinity);
    if (next === rest[0] && !followed(h)) {
      return;
    }
    yield* h.send(h.clicks.walk(next));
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
