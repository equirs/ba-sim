import type { Tile } from "../tile";
import type { ActionAnimation } from "./appearance";

// a model catches up well before this many ticks
const KEPT_TICKS = 16;

/** The client cycles each animation that holds the player's model in place lasts. */
export const HOLD_CYCLES: Readonly<Partial<Record<ActionAnimation, number>>> = {
  shrink: 125,
  load: 46,
  "fill-vial": 47,
  "use-vial": 43,
  "drink-spring": 140,
};

/**
 * The steps a player takes from the tick an animation starts to hold their model in place. The client walks the model
 * along them once the animation ends, so it trails the player for a while.
 */
export interface HeldWalk {
  readonly startedOn: number;
  /** How long the animation holds the model, in client cycles. */
  readonly cycles: number;
  readonly from: Tile;
  /** Each tick's steps, starting with the animation's first tick. */
  readonly steps: readonly (readonly Tile[])[];
}

/** Returns the walk with this tick's steps added, or null once the model has long caught up. */
export function addSteps(walk: HeldWalk, steps: readonly Tile[]): HeldWalk | null {
  return walk.steps.length >= KEPT_TICKS ? null : { ...walk, steps: [...walk.steps, steps] };
}
