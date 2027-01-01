import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";

/** An actor's tiles this tick, with the steps of a player, who can take two. */
export interface MovingActor {
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly stepsThisTick?: readonly Tile[];
}

/** A step from one tile to the next. */
export interface Step {
  readonly from: Tile;
  readonly to: Tile;
}

/** Returns where an actor is drawn partway through the tick. */
export type PlaceOf = (actor: MovingActor, progress: number) => Point;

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

/** Returns the step an actor is taking partway through the tick, with up to two steps a tick. */
export function stepAt(start: Tile, steps: readonly Tile[], progress: number): Step | null {
  if (steps.length === 0) {
    return null;
  }
  const index = Math.min(Math.floor(progress * steps.length), steps.length - 1);
  return { from: index === 0 ? start : steps[index - 1]!, to: steps[index]! };
}
