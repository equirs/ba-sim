import type { Tile } from "../../core/api";
import type { PoisonTracker } from "../penance/poison";

/**
 * A step of a healer's code, clicked between two times. It feeds a healer more foods (by spawn order), or feeds nearby
 * healers the foods they're still owed from earlier steps. With `toHold`, the player then walks to the hold tile for
 * the next spawn. If a step ends after the next one's start, the next one waits.
 *
 * @category Healer codes
 */
export type CodeStep = (
  | {
      readonly healer: number;
      readonly foods: number;
      /** Whether the player feeds from the hold tile, which blocks a healer walking past. Else the player chases. */
      readonly hold?: true;

      /** Whether the player follows a healer that walks off the hold tile, clicking it each tick until it's fed. */
      readonly follow?: true;
      /** Whether the hold feeds only this healer, leaving the others owed food for later steps. */
      readonly alone?: true;
      /**
       * Whether to click an approaching healer once its next step is right beside the player, so the food lands as it
       * arrives.
       */
      readonly meet?: true;
      /**
       * Whether the player stops on the way to the hold tile while the fresh healer chases them, since walking away
       * would delay its first food.
       */
      readonly waitFirst?: true;
      /**
       * Whether a following player chases a fresh healer that leaves the hold for a teammate, since it won't come back.
       */
      readonly chaseLured?: true;
      /**
       * An older healer to also feed its owed food once the step's healer is fed, if it's within reach, e.g. one whose
       * death makes room for the next spawn.
       */
      readonly alsoFeeds?: { readonly healer: number; readonly reach: number };
    }
  | { readonly owed: true }
) & {
  readonly from: number;
  readonly until: number;
  /** How far from the player a healer can be to get fed, whether from the hold tile, in a chase or in a catch-up. */
  readonly reach?: number;
  /** Whether a catch-up also uses spare food on healers that would outlive the code's end. */
  readonly extra?: true;
  /**
   * Only catches up healers that have eaten fewer foods than this, e.g. the fewest that a healer can die on time with.
   */
  readonly minimum?: number;
  /** Whether a chase goes straight for the healer, even through a runner's path, e.g. where bumps do little harm. */
  readonly direct?: true;
  /** Whether a chase clicks the healer once, not each tick (e.g. W7 X 3x's run-up). */
  readonly oneClick?: true;
  readonly toHold?: true;
  /**
   * Whether `toHold` skips the walk if time runs out with the step's healer beside the player, who then keeps feeding
   * it.
   */
  readonly stay?: true;
};

/**
 * A code being played: the foods each healer gets in the steps so far, by spawn order, and how to play the rest.
 *
 * @category Healer codes
 */
export interface CodePlay {
  readonly foods: Map<number, number>;
  /** The code's best end tick. Healers that would die later get fed first. */
  readonly endTick: number;
  /** Counts the healers' hitsplats. The script has to update it every tick. */
  readonly tracker: PoisonTracker;
  /** Returns the tile to feed fresh healers from. */
  readonly hold: () => Tile;
}
