import type { HealerApi, ScriptSteps } from "../../core/api";
import type { BadBlueFoods } from "./bad-blue-healer";
import { feedNear, foodsOwed, landAtOrAfter } from "../../utils/healer/code-feeding";
import type { Deadline } from "../../utils/healer/healers";
import { distanceTo } from "../../utils/penance/last-seen";
import { TICK } from "../../core/time";

const [TWELVE, EIGHTEEN, TWENTY_FOUR, THIRTY, THIRTY_SIX, FORTY_TWO] = [2, 3, 4, 5, 6, 7];

/** A second call rp: the healer's total foods once it's fed, landing at or after this time. */
export interface BlueRp {
  readonly id: number;
  readonly foods: number;
  readonly from: number;
}

/** Differences between the 1x and 2x alch codes. */
export interface BlueCode {
  readonly alch: boolean;
  /** First call takes before stocking. */
  readonly takes: number;
  /** 12s, 18s and 24s first call foods. */
  readonly firstCall: readonly (readonly [number, number])[];
  /** Second call rps: before the 36s, before the 42s, and after it. */
  readonly rps: readonly [readonly BlueRp[], readonly BlueRp[], readonly BlueRp[]];
  /** Latest you can leave for the restock and still have time to spam the reserves. */
  readonly leaveForRestock: number;
  readonly restockTakes: number;
  /** Spam the 42s first from here, after the 30s and 36s. */
  readonly fortyTwoFrom: number;
  /** Best possible end, in seconds. */
  readonly end: number;
  /**
   * Whether to feed a healer that's already beside you before walking to a higher priority one. Helps 2x make 75.0 with
   * healers spread over three lure tiles, but messes up 1x's timed rps.
   */
  readonly spamStaysPut: boolean;
  readonly badBlue: BadBlueFoods;
}

/** `9(27) 1 1 1 // 0 1 1(42) 2[45](45) 1 1 1`, 1x overstock. */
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
    // 24s's first rp lands before 45.0, second after. if you miss the first, feed it after the 42s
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

/** 9(27) 1 2 3 1/0 // 0 1(33) 1(36) 1(42) 0/1 1 1, 2x overstock with a horn alch. */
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
 * Returns how many total foods each healer should have, counting rps that can land from this time on and the first food
 * on the 30s, 36s and 42s. In spawn order.
 */
export function blueFoodsDue({ rps }: BlueCode, seconds: number): (readonly [number, number])[] {
  const due = rps.flat().filter(({ from }) => canLandFrom(seconds, from));
  const foodsOf = (id: number) => Math.max(0, ...due.filter((rp) => rp.id === id).map(({ foods }) => foods));
  return [
    ...[TWELVE, EIGHTEEN, TWENTY_FOUR].map((id) => [id, foodsOf(id)] as const),
    ...[THIRTY, THIRTY_SIX, FORTY_TWO].map((id) => [id, 1] as const),
  ];
}

// whether a food clicked at this time lands at or after `from`
function canLandFrom(seconds: number, from: number): boolean {
  return seconds >= from - TICK - TICK / 2;
}

// how far to go for a second call rp
const RP_REACH = 8;

/**
 * Rp whoever is closest out of those that can land now, e.g. the 12s or 24s. If it's too early for all of them, wait
 * for the next one. Skips healers out of reach.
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
