import type { HeldWalk } from "../../sim/player/held-walk";
import type { Player } from "../../sim/player/player";
import type { Point } from "../camera";
import { positionAlong, stepAt, type Step } from "./interpolate";

const CYCLES_PER_TICK = 30;
// the shrink's animation holds the model for 125 client cycles
const HOLD_TICKS = 125 / CYCLES_PER_TICK;
// how long a catching up model takes for a tile, at 8 fine units a cycle for a walked one and 16 for a run one
const FINE = 128;
const WALKED_TILE_TICKS = FINE / 8 / CYCLES_PER_TICK;
const RUN_TILE_TICKS = FINE / 16 / CYCLES_PER_TICK;

/** Where a player's model is this frame, and how it's moving. */
export interface PlayerMotion {
  readonly at: Point;
  /** The step the model is taking, if any. */
  readonly step: Step | null;
  /** The tiles it moves a tick: 0 standing, 1 walking or 2 running. */
  readonly pace: number;
}

/** Returns a player's drawn motion, which trails their true tile while and after an animation holds the model. */
export function playerMotion(player: Player, tick: number, progress: number): PlayerMotion {
  const { appearance, previousPosition, stepsThisTick } = player;
  const { heldWalk } = appearance;
  const trailing = heldWalk === null ? null : trailingMotion(heldWalk, tick + progress);
  return (
    trailing ?? {
      at: positionAlong(previousPosition, stepsThisTick, progress),
      step: stepAt(previousPosition, stepsThisTick, progress),
      pace: stepsThisTick.length,
    }
  );
}

// the motion of a model that's behind the player, or null once it has caught up
function trailingMotion({ startedOn, from, steps }: HeldWalk, now: number): PlayerMotion | null {
  let left = Math.max(now - startedOn - HOLD_TICKS, 0);
  let at = from;
  for (const [i, tiles] of steps.entries()) {
    const tileTicks = tiles.length > 1 ? RUN_TILE_TICKS : WALKED_TILE_TICKS;
    for (const [j, to] of tiles.entries()) {
      const along = left / tileTicks;
      // when the player is that far along
      const due = startedOn + i + (j + Math.min(along, 1)) / tiles.length;
      if (due > now) {
        return null;
      }
      if (along < 1) {
        const step = along > 0 ? { from: at, to } : null;
        // the client shows the run animation at either speed
        return { at: positionAlong(at, [to], along), step, pace: step === null ? 0 : 2 };
      }
      left -= tileTicks;
      at = to;
    }
  }
  return null;
}
