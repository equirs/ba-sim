import type { Runner } from "../sim/runners/runner";
import type { Point } from "./camera";
import { positionAlong } from "./interpolate";
import { stackOffset, stackSlots, type StackSlot } from "./stack-layout";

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
