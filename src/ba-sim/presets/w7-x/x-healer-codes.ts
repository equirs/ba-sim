import type { Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { tile } from "../../core/tile";
import type { CodeStep } from "../../utils/healer/code-steps";

/** Differences between the 2x and 3x codes. */
export interface XSevenCode {
  /** First call takes before stocking. */
  readonly takes: number;
  /**
   * Where to walk to meet the 6s, which coll brings down x=45. Click these right after stocking, or at the given time.
   */
  readonly runUp: readonly { readonly at: number; readonly to: Tile }[];
  /** 6s's first food, once you can see it. */
  readonly six: { readonly from: number; readonly oneClick?: true };
  /** Feed the 6s's first food from this tile, e.g. from north of it so you don't block its lure on coll. */
  readonly sixFrom?: Tile;
  readonly twentyFourFoods: number;
  /**
   * Whether to finish the 12s and 18s before the 24s's second food if they're behind at 24.0. The 24s then only gets 1.
   */
  readonly catchUpFirst?: true;
  /** Second call foods on the 42s, 48s and 54s. */
  readonly reserveFoods: readonly [number, number, number];
  readonly end: number;
}

/** 2(27) 6 6 1 // 0 0 0 1 1-3 9 11, double overstock. */
export const X_SEVEN_TWO_X: XSevenCode = {
  takes: 2,
  // up the east side, then toward the 6s
  runUp: [
    { at: 0, to: tile(45, 37) },
    { at: 7.8, to: tile(43, 44) },
  ],
  six: { from: 6.0 },
  twentyFourFoods: 1,
  reserveFoods: [2, 9, 11],
  end: 66.0,
};

/** 2(27) 6 6 2 // 0 0 0 1 3 10 12. Take at 1.2, 2.4 and 3.0, stock at 3.6. */
export const X_SEVEN_THREE_X: XSevenCode = {
  takes: 3,
  // 1sw of trap
  runUp: [{ at: 0, to: tile(44, 33) }],
  sixFrom: tile(44, 33),
  six: { from: 8.4, oneClick: true },
  twentyFourFoods: 2,
  catchUpFirst: true,
  reserveFoods: [3, 10, 12],
  end: 63.6,
};

const TO_HOLD = { toHold: true, stay: true } as const;

/** First call until 24.0: 1 on the 6s as it follows coll, then the 12s and 18s. */
export function xSevenFirstCall({ six }: XSevenCode): CodeStep[] {
  return [
    { healer: 1, foods: 1, until: 11.4, ...six },
    // if the 12s is wandering, leave it here so you're ready for the 18s
    { healer: 2, foods: 6, from: 11.4, until: 18.0, hold: true, follow: true, meet: true },
    // first food must land by 20.4, don't walk away from an 18s that's coming to you
    {
      healer: 3,
      foods: 6,
      from: 18.0,
      until: 24.0,
      hold: true,
      follow: true,
      meet: true,
      waitFirst: true,
      chaseLured: true,
      ...TO_HOLD,
    },
  ];
}

const CALL_CHANGE = 30.0;
const TWENTY_FOUR = 4;
// rp the 6s on the cubby (42,31) before the call changes, even if it might land on the change
const SIX_RP: CodeStep = { healer: 1, foods: 1, from: 24.6, until: CALL_CHANGE, hold: true, reach: 2, alone: true };

/**
 * First call from 24.0: the 24s, catch up the 12s and 18s, then the 6s's rp.
 * If the 12s or 18s is behind and the code catches up first, only give the 24s 1 and finish them.
 */
export function xSevenFirstCallEnd({ twentyFourFoods, catchUpFirst }: XSevenCode, behind: boolean): CodeStep[] {
  // 24s comes to you, wherever the 12s or 18s took you
  const twentyFour = { healer: TWENTY_FOUR, from: 24.0, until: 26.4, direct: true } as const;
  if (catchUpFirst === true && behind) {
    return [
      { ...twentyFour, foods: 1 },
      { owed: true, from: 24.6, until: 29.4, reach: Infinity, direct: true },
      SIX_RP,
    ];
  }
  return [
    { ...twentyFour, foods: twentyFourFoods },
    // finish anyone right next to you that's almost done
    { owed: true, from: 24.6, until: 25.8, reach: 2, direct: true },
    // then get at least 5 on the 12s and 18s before the 6s's rp
    { owed: true, from: 24.6, until: 29.4, reach: Infinity, minimum: 5, direct: true },
    SIX_RP,
  ];
}

/** 24s's rp on the way back up from the restock, often before the 42s. */
export const X_SEVEN_TWENTY_FOUR_STEP: CodeStep = {
  healer: TWENTY_FOUR,
  foods: 1,
  from: 39.0,
  until: 0,
  direct: true,
  ...TO_HOLD,
};

/** 42s's first food, from its spawn until a tick before the 48s. */
export function xSevenFortyTwoFirst([first, second]: readonly number[]): CodeStep {
  return { healer: 5, foods: 1, from: first!, until: second! - TICK, direct: true };
}

/**
 * The reserves, after the 42s's first food: finish the 42s, then the 48s and 54s, leftover food goes on the 42s. If the
 * 42s doesn't need more, go to the 48s.
 * Walk straight at healers, bumping runners rarely matters on this wave.
 */
export function xSevenReserves(
  { reserveFoods: [, fortyEight, fiftyFour] }: XSevenCode,
  [first, second, last]: readonly number[],
  end: number,
  fortyTwoFoods: number,
): CodeStep[] {
  const fortyTwo: CodeStep[] =
    fortyTwoFoods > 0
      ? [{ healer: 5, foods: fortyTwoFoods, from: first!, until: second! - TICK, direct: true, ...TO_HOLD }]
      : [];
  return [
    ...fortyTwo,
    { healer: 6, foods: fortyEight, from: second! - TICK, until: last!, hold: true, ...TO_HOLD },
    { healer: 7, foods: fiftyFour, from: last!, until: end, hold: true, reach: 2, follow: true, ...TO_HOLD },
    { owed: true, from: last!, until: end, reach: Infinity, extra: true },
  ];
}
