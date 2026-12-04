import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";

/** An actor's tiles this tick, with the steps of a player, who can take two. */
export interface MovingActor {
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly stepsThisTick?: readonly Tile[];
}

/** Returns this tick's steps of an actor. */
export function actorSteps({ position, previousPosition, stepsThisTick }: MovingActor): readonly Tile[] {
  const moved = position.x !== previousPosition.x || position.y !== previousPosition.y;
  return stepsThisTick ?? (moved ? [position] : []);
}

/** Returns where an actor is partway through the tick. */
export function actorAlong(actor: MovingActor, progress: number): Point {
  return positionAlong(actor.previousPosition, actorSteps(actor), progress);
}

/**
 * Returns the world point between tile centers along this tick's steps, where progress runs from 0
 * at the start tile to 1 at the last step.
 */
export function positionAlong(start: Tile, steps: readonly Tile[], progress: number): Point {
  if (steps.length === 0) {
    return { x: start.x + 0.5, y: start.y + 0.5 };
  }
  const scaled = progress * steps.length;
  const index = Math.min(Math.floor(scaled), steps.length - 1);
  const from = index === 0 ? start : steps[index - 1]!;
  const to = steps[index]!;
  const fraction = scaled - index;
  return {
    x: from.x + 0.5 + (to.x - from.x) * fraction,
    y: from.y + 0.5 + (to.y - from.y) * fraction,
  };
}
