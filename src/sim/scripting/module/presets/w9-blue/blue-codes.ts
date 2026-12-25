import type { HealerApi, ScriptSteps } from "../../core/api";
import type { BadBlueFoods } from "./bad-blue-healer";
import { feedNear, foodsOwed, landAtOrAfter } from "../../utils/healer/code-feeding";
import type { Deadline } from "../../utils/healer/healers";
import { distanceTo } from "../../utils/penance/last-seen";
import { TICK } from "../../core/time";

const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
const THIRTY = 5;
const THIRTY_SIX = 6;
const FORTY_TWO = 7;

/** A food of the second call: the healer's foods all wave once it's fed, landing at or after the time (code). */
export interface BlueRp {
  readonly id: number;
  readonly foods: number;
  readonly from: number;
}

/** What the W9 Blue healer's 1x and 2x alch codes do differently. */
export interface BlueCode {
  readonly alch: boolean;
  /** The first call's takes before the Stock-Up. */
  readonly takes: number;
  /** The 12s's, 18s's and 24s's foods in the first call. */
  readonly firstCall: readonly (readonly [number, number])[];
  /** The second call's rps before the 36s's first food, before the 42s's, and after it. */
  readonly rps: readonly [readonly BlueRp[], readonly BlueRp[], readonly BlueRp[]];
  /** The latest the healer player leaves for the restock, which leaves time to spam the reserves. */
  readonly leaveForRestock: number;
  readonly restockTakes: number;
  /** The 42s comes first in the spam from then, after the 30s and 36s (code). */
  readonly fortyTwoFrom: number;
  /** The best end, in seconds. */
  readonly end: number;
  /**
   * Whether the spam feeds a healer beside the player before walking to one first in its order. This helps the 2x's
   * 75.0 with healers staggered over three lure tiles, but not the 1x's timed spam rps.
   */
  readonly spamStaysPut: boolean;
  readonly badBlue: BadBlueFoods;
}

/** `9(27) 1 1 1 // 0 1 1(42) 2[45](45) 1 1 1`, a 1x overstock. */
export const BLUE_ONE_X: BlueCode = {
  alch: false,
  takes: 1,
  firstCall: [
    [TWELVE, 1],
    [EIGHTEEN, 1],
    [TWENTY_FOUR, 1],
  ],
  rps: [
    [],
    [
      { id: TWELVE, foods: 2, from: 0 },
      { id: TWENTY_FOUR, foods: 2, from: 0 },
    ],
    // the 24s's first rp lands before 45.0 and its second after, so a missed first one goes in after the 42s's food
    [
      { id: TWENTY_FOUR, foods: 2, from: 0 },
      { id: EIGHTEEN, foods: 2, from: 42.0 },
      { id: TWENTY_FOUR, foods: 3, from: 45.0 },
    ],
  ],
  leaveForRestock: 48.0,
  restockTakes: 3,
  fortyTwoFrom: 69.0,
  end: 78.0,
  spamStaysPut: false,
  badBlue: { eighteen: 2, twentyFour: 2 },
};

/** 9(27) 1 2 3 1/0 // 0 1(33) 1(36) 1(42) 0/1 1 1, a 2x overstock after a horn alch. */
export const BLUE_TWO_X: BlueCode = {
  alch: true,
  takes: 2,
  firstCall: [
    [TWELVE, 1],
    [EIGHTEEN, 2],
    [TWENTY_FOUR, 3],
  ],
  rps: [
    [{ id: TWELVE, foods: 2, from: 33.0 }],
    [{ id: EIGHTEEN, foods: 3, from: 36.0 }],
    [{ id: TWENTY_FOUR, foods: 4, from: 42.0 }],
  ],
  leaveForRestock: 45.0,
  restockTakes: 4,
  fortyTwoFrom: 66.0,
  end: 75.0,
  spamStaysPut: true,
  badBlue: { eighteen: 3, twentyFour: 4 },
};

/**
 * Returns each healer's foods all wave by the second call's rps that can land from the time on, and the 30s's, 36s's
 * and 42s's first, in spawn order.
 */
export function blueFoodsDue({ rps }: BlueCode, seconds: number): (readonly [number, number])[] {
  const due = rps.flat().filter(({ from }) => canLandFrom(seconds, from));
  const foodsOf = (id: number) => Math.max(0, ...due.filter((rp) => rp.id === id).map(({ foods }) => foods));
  return [
    ...[TWELVE, EIGHTEEN, TWENTY_FOUR].map((id) => [id, foodsOf(id)] as const),
    ...[THIRTY, THIRTY_SIX, FORTY_TWO].map((id) => [id, 1] as const),
  ];
}

// how far the player goes for a second call rp
const RP_REACH = 8;

/**
 * Feeds the rps, each landing at or after its time, the nearest first of those that can land now, e.g. the 12s or the
 * 24s, whichever is closer. It waits for the next time when none can land yet, and skips healers out of reach.
 */
export function* feedBlueRps(h: HealerApi, rps: readonly BlueRp[], deadline: Deadline): ScriptSteps {
  let left = [...rps];
  while (left.length > 0) {
    const due = left.filter(({ from }) => canLandFrom(h.time, from));
    if (due.length === 0) {
      const next = left.reduce((first, rp) => (rp.from < first.from ? rp : first));
      yield* landAtOrAfter(h, next.from, next.id);
      continue;
    }
    const { id, foods } = due.sort((a, b) => distanceTo(h, a.id) - distanceTo(h, b.id))[0]!;
    left = left.filter((rp) => rp !== due[0]);
    yield* feedNear(h, id, foodsOwed(h, id, foods), { deadline, reach: RP_REACH });
  }
}

// whether a food clicked at the time lands at or after `from`
function canLandFrom(seconds: number, from: number): boolean {
  return seconds >= from - TICK - TICK / 2;
}
