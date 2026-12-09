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
  reserveFoods: [3, 10, 12],
  end: 63.6,
};

/**
 * Returns the first call's steps: the 6s's first food as it follows the collector, and its rp on the cubby (42,31) before
 * the call change, even if it may land on the change (user).
 */
export function xSevenFirstCall({ six, twentyFourFoods }: XSevenCode): CodeStep[] {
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
    // the 24s comes to the player, wherever a roaming 12s or 18s took them (recording)
    { healer: TWENTY_FOUR, foods: twentyFourFoods, from: 24.0, until: 26.4, direct: true },
    // the code's last foods on a healer right by the player, which it can easily land (user)
    { owed: true, from: 24.6, until: 25.8, reach: 2, direct: true },
    // then at least 5 on the 12s and 18s, before the 6s's rp (user)
    { owed: true, from: 24.6, until: 29.4, reach: Infinity, minimum: 5, direct: true },
    { healer: 1, foods: 1, from: 24.6, until: CALL_CHANGE, hold: true, reach: 2, alone: true },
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

/**
 * Returns the second call's reserve steps from their spawns: the 42s, which dies mostly to reds, then the 48s and 54s,
 * and food left goes on the 42s (user). Runner bumps do little harm in this wave, so the chases go straight for the
 * healers (user).
 */
export function xSevenReserves(
  { reserveFoods: [, fortyEight, fiftyFour] }: XSevenCode,
  [first, second, last]: readonly number[],
  end: number,
  fifthFoods: number,
): CodeStep[] {
  return [
    { healer: 5, foods: 1, from: first!, until: second! - TICK, direct: true },
    { healer: 5, foods: fifthFoods - 1, from: first!, until: second! - TICK, direct: true, ...TO_HOLD },
    { healer: 6, foods: fortyEight, from: second! - TICK, until: last!, hold: true, ...TO_HOLD },
    { healer: 7, foods: fiftyFour, from: last!, until: end, hold: true, reach: 2, follow: true, ...TO_HOLD },
    { owed: true, from: last!, until: end, reach: Infinity, extra: true },
  ];
}
