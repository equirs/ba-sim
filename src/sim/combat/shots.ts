import type { Arrow } from "../items/items";
import type { Tile } from "../tile";

/** An actor a shot homes on. */
export interface ShotEnd {
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly stepsThisTick?: readonly Tile[];
}

/** What a ranged attack fires. */
export type ShotKind =
  | { readonly kind: "arrow"; readonly arrow: Arrow | "ranger-arrow" }
  /** The dark bow's arrows, one per arrow worn. */
  | { readonly kind: "dark-bow"; readonly arrow: Arrow; readonly arrows: number }
  /** The magic shortbow (i) spec's arrows, one per arrow worn. */
  | { readonly kind: "msb-spec"; readonly arrows: number }
  | { readonly kind: "dart" }
  /** The venator's arrow, then its bounces between the npcs it reaches in turn. */
  | { readonly kind: "venator"; readonly bounces: readonly ShotEnd[] };

/** A ranged attack fired from a tile at an actor on the tick its attack starts, which the views draw. */
export type Shot = ShotKind & {
  readonly from: Tile;
  readonly target: ShotEnd;
  readonly distance: number;
  readonly tick: number;
};
