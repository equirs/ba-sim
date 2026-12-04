import type { Game } from "../../sim/game";
import type { Runner } from "../../sim/penance/runners/runner";
import { runnerPath } from "../../sim/penance/runners/runner-movement";
import type { Point } from "../camera";
import { positionAlong } from "./interpolate";
import { stackOffset, stackSlots, type StackSlot } from "../canvas/stack-layout";

export interface RunnerPlacement {
  readonly runner: Runner;
  /** The runner's tile position partway through the tick. */
  readonly center: Point;
  /** Where to draw the runner, spread from the center when it shares a tile. */
  readonly at: Point;
  readonly slot: StackSlot;
}

/** Returns where to draw each runner this frame, so a stack of runners doesn't look like one. */
export function placeRunners(runners: readonly Runner[], progress: number): RunnerPlacement[] {
  const slots = stackSlots(runners, (runner) => runner.position);
  return runners.map((runner) => {
    const slot = slots.get(runner) ?? { index: 0, size: 1 };
    const moved = runner.position !== runner.previousPosition;
    const center = positionAlong(runner.previousPosition, moved ? [runner.position] : [], progress);
    return { runner, center, at: { x: center.x + stackOffset(slot), y: center.y }, slot };
  });
}

/**
 * Returns the points of the runner's path line, from its center through its tile to its destination. Passing through
 * its tile keeps every segment straight or diagonal while it moves.
 */
export function runnerPathLine(game: Game, runner: Runner, center: Point): Point[] {
  return [center, runner.position, ...runnerPath(game, runner)].map((point, i) =>
    i === 0 ? point : { x: point.x + 0.5, y: point.y + 0.5 },
  );
}
