import type { HealerApi, ScriptSteps, Tile } from "../../core/api";
import { TICK } from "../../core/time";
import { tile } from "../../core/tile";
import type { CodeStep } from "../healer/healer-codes";
import { stockFirstCall } from "../healer/first-stock";
import { doubleOverstock } from "../healer/restocking";

const CALL_CHANGE = 30.0;
const TWENTY_FOUR = 4;
const TO_HOLD = { toHold: true, stay: true } as const;

/** What the W7 X healer's 2x and 3x codes do differently. */
export interface XSevenCode {
  readonly overstock: (h: HealerApi) => ScriptSteps;
  /** The walks to the 6s, which the collector brings down x=45, clicked right after the overstock or at a time. */
  readonly runUp: readonly { readonly at: number; readonly to: Tile }[];
  /** The 6s's first food's step, from once the 6s is in view. */
  readonly six: { readonly from: number; readonly oneClick?: true };
  /**
   * The tile the player feeds the 6s's first food from, once standing on it, e.g. north of the 6s so a feed from the south
   * doesn't block its lure onto the collector (user).
   */
  readonly sixFrom?: Tile;
  readonly twentyFourFoods: number;
  /**
   * Whether the 12s and 18s get all their foods before the 24s's second when they're behind at 24.0, which leaves the 24s
   * on 1 (user).
   */
  readonly catchUpFirst?: true;
  /** The second call's foods on the 42s, 48s and 54s. */
  readonly reserveFoods: readonly [number, number, number];
  readonly end: number;
}

/** 2(27) 6 6 1 // 0 0 0 1 1-3 9 11, a double overstock (user). */
export const X_SEVEN_TWO_X: XSevenCode = {
  overstock: doubleOverstock,
  // up the east side, then toward the 6s (recording)
  runUp: [
    { at: 0, to: tile(45, 37) },
    { at: 7.8, to: tile(43, 44) },
  ],
  six: { from: 6.0 },
  twentyFourFoods: 1,
  reserveFoods: [2, 9, 11],
  end: 66.0,
};

/** 2(27) 6 6 2 // 0 0 0 1 3 10 12, takes on 1.2, 2.4 and 3.0 and a stock on 3.6 (user's recording). */
export const X_SEVEN_THREE_X: XSevenCode = {
  overstock: function* (h) {
    yield* stockFirstCall(h, 3);
  },
  // 1 south-west of the trap (user's recording)
  runUp: [{ at: 0, to: tile(44, 33) }],
  sixFrom: tile(44, 33),
  six: { from: 8.4, oneClick: true },
  twentyFourFoods: 2,
  catchUpFirst: true,
  reserveFoods: [3, 10, 12],
  end: 63.6,
};

// the 6s's rp on the cubby (42,31) before the call change, even if it may land on the change (user)
const SIX_RP: CodeStep = { healer: 1, foods: 1, from: 24.6, until: CALL_CHANGE, hold: true, reach: 2, alone: true };

/** Returns the first call's steps until 24.0: the 6s's first food as it follows the collector, then the 12s and 18s. */
export function xSevenFirstCall({ six }: XSevenCode): CodeStep[] {
  return [
    { healer: 1, foods: 1, until: 11.4, ...six },
    // a 12s that roams gets left then, so the player is ready for the 18s (recording)
    { healer: 2, foods: 6, from: 11.4, until: 18.0, hold: true, follow: true, meet: true },
    // its first food is due by 20.4 (user), so a chasing 18s isn't walked away from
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

/**
 * Returns the first call's steps from 24.0: the 24s, catch-ups on the 12s and 18s, then the 6s's rp. With the 12s or 18s
 * behind, a code that catches up first gives the 24s 1 food and the 12s and 18s all of theirs (user).
 */
export function xSevenFirstCallEnd({ twentyFourFoods, catchUpFirst }: XSevenCode, behind: boolean): CodeStep[] {
  // the 24s comes to the player, wherever a roaming 12s or 18s took them (recording)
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
    // the code's last foods on a healer right by the player, which it can easily land (user)
    { owed: true, from: 24.6, until: 25.8, reach: 2, direct: true },
    // then at least 5 on the 12s and 18s, before the 6s's rp (user)
    { owed: true, from: 24.6, until: 29.4, reach: Infinity, minimum: 5, direct: true },
    SIX_RP,
  ];
}

/** The 24s's rp on the way back up from the restock, often before the 42s (user). */
export const X_SEVEN_TWENTY_FOUR_STEP: CodeStep = {
  healer: TWENTY_FOUR,
  foods: 1,
  from: 39.0,
  until: 0,
  direct: true,
  ...TO_HOLD,
};

/** The 42s's first food, from its spawn until a tick before the 48s's. */
export function xSevenFortyTwoFirst([first, second]: readonly number[]): CodeStep {
  return { healer: 5, foods: 1, from: first!, until: second! - TICK, direct: true };
}

/**
 * Returns the second call's reserve steps from their spawns, after the 42s's first food: the 42s's other foods, which
 * reds mostly kill it with, then the 48s and 54s, and food left goes on the 42s (user). Runner bumps do little harm in this
 * wave, so the chases go straight for the healers (user). With no more foods for the 42s, the player goes on to the 48s.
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
