import type { Tile } from "../../core/api";
import type { PoisonTracker } from "../penance/poison";

/**
 * A step of a healer's code, clicked from a time until another: more foods for a healer by spawn order, or the foods
 * each healer nearby is still owed from earlier steps. Then a walk to the hold tile for the next spawn. A step can end
 * past the next one's start, which then waits.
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
      /** Whether the player clicks a coming healer once its next step is right beside them, so the food lands as it arrives. */
      readonly meet?: true;
      /**
       * Whether the player stops on the way to the hold tile while the fresh healer chases them, so walking away
       * doesn't make its first food late.
       */
      readonly waitFirst?: true;
      /** Whether a following player chases a fresh healer that walks off the hold after a teammate, since it won't come back. */
      readonly chaseLured?: true;
      /**
       * An older healer the hold also feeds its owed food within reach once the step's healer is fed, e.g. one whose
       * death frees the cap for the next spawn.
       */
      readonly alsoFeeds?: { readonly healer: number; readonly reach: number };
    }
  | { readonly owed: true }
) & {
  readonly from: number;
  readonly until: number;
  /** How far from the player a healer gets fed from the hold tile, chased or caught up on. */
  readonly reach?: number;
  /** Whether a catch-up also uses spare food on healers that would outlive the code's end. */
  readonly extra?: true;
  /** Catches up only healers that have eaten fewer foods than this, e.g. the fewest a healer can die on time with. */
  readonly minimum?: number;
  /** Whether a chase goes straight for the healer, even through a runner's way, e.g. where bumps do little harm. */
  readonly direct?: true;
  /** Whether a chase clicks the healer once, not each tick (e.g. W7 X 3x's run-up). */
  readonly oneClick?: true;
  readonly toHold?: true;
  /** Whether `toHold` skips the walk when the time runs out with the step's healer beside the player, who keeps feeding it. */
  readonly stay?: true;
};

/**
 * A code being played: the foods each healer gets in the steps so far, by spawn order, and how to play the rest.
 *
 * @category Healer codes
 */
export interface CodePlay {
  readonly foods: Map<number, number>;
  /** The code's best end tick, which a healer that would die later needs food for first. */
  readonly end: number;
  /** Counts the healers' hitsplats. The script updates it every tick. */
  readonly tracker: PoisonTracker;
  /** Returns the tile to feed fresh healers from. */
  readonly hold: () => Tile;
}
