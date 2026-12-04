import type { Tile } from "../../../sim/tile";
import type { Point } from "../../camera";
import type { ClipName } from "../models/model-animations";

// the client's angles run clockwise looking down from south (0), with 2048 to a full turn
const FULL_TURN = 2048;
const HALF_TURN = FULL_TURN / 2;
// an actor's turn speed in those units per 20ms client cycle, 32 for every actor here in the cache
const TURN_SPEED = 32;
const RADIANS_PER_ANGLE = 325.949;
const CYCLES_PER_TICK = 30;
// a longer gap between frames (e.g. a timeline jump) snaps the actor instead of showing it turn
const MAX_TURN_CYCLES = 60;
// the walk animation's sector around the direction of travel, and the sidestep sectors beyond it
const FORWARD_SECTOR = 256;
const SIDE_SECTOR = 768;

/** What an actor turns toward this frame, the first given taking priority, as the client picks it. */
export interface TurnGoal {
  /** Where the actor stands this frame. */
  readonly at: Point;
  /** A tile's center it was told to face. */
  readonly faceTile?: Point | null;
  /** The actor it is interacting with, at that actor's drawn position. */
  readonly faceActor?: Point | null;
  /** The tile step it is taking, if any. */
  readonly step?: { readonly from: Tile; readonly to: Tile } | null;
}

/** An actor's turn this frame. */
export interface ActorTurn {
  /** The model's turn about the vertical axis in radians. */
  readonly radians: number;
  /** Whether the model hasn't reached the way it should face. */
  readonly turning: boolean;
  /** Which walk animation the step shows, or null when not stepping. */
  readonly walkClip: ClipName | null;
}

interface TurnState {
  rotation: number;
  orientation: number;
  cycle: number;
  turning: boolean;
}

/** Returns the client's angle for facing along an offset, which keeps the old angle when the offset is empty. */
export function angleToward(dx: number, dy: number, otherwise: number): number {
  if (dx === 0 && dy === 0) {
    return otherwise;
  }
  return Math.trunc(Math.atan2(-dx, -dy) * RADIANS_PER_ANGLE) & (FULL_TURN - 1);
}

/** Returns the walk animation for travel at an angle, given the way the model currently faces. */
export function walkClipFor(travel: number, rotation: number): ClipName {
  const offset = signedOffset(travel, rotation);
  if (Math.abs(offset) <= FORWARD_SECTOR) {
    return "walk";
  }
  if (offset >= FORWARD_SECTOR && offset < SIDE_SECTOR) {
    return "walk-right";
  }
  return offset <= -FORWARD_SECTOR && offset >= -SIDE_SECTOR ? "walk-left" : "walk-back";
}

function signedOffset(to: number, from: number): number {
  const offset = (to - from) & (FULL_TURN - 1);
  return offset > HALF_TURN ? offset - FULL_TURN : offset;
}

/**
 * Turns actors as the client does: each picks an orientation, and its model closes the gap at a fixed speed through the
 * shorter way around. An actor with a target keeps facing it at any angle while walking, so it can sidestep.
 */
export class ActorTurning {
  private readonly states = new WeakMap<object, TurnState>();

  /** Advances the actor's turn to the time in ticks. */
  update(actor: object, goal: TurnGoal, ticks: number): ActorTurn {
    const cycle = Math.floor(ticks * CYCLES_PER_TICK);
    let state = this.states.get(actor);
    const orientation = goalAngle(goal, state?.orientation ?? 0);
    if (state === undefined || cycle < state.cycle || cycle - state.cycle > MAX_TURN_CYCLES) {
      state = { rotation: orientation, orientation, cycle, turning: false };
      this.states.set(actor, state);
    }
    state.orientation = orientation;
    for (; state.cycle < cycle; state.cycle++) {
      stepTurn(state);
    }
    return {
      radians: -(state.rotation / FULL_TURN) * Math.PI * 2,
      turning: state.turning,
      walkClip: goal.step ? walkClipFor(stepAngle(goal.step), state.rotation) : null,
    };
  }
}

function goalAngle({ at, faceTile, faceActor, step }: TurnGoal, current: number): number {
  const faced = faceTile ?? faceActor;
  if (faced) {
    return angleToward(faced.x - at.x, faced.y - at.y, current);
  }
  return step ? stepAngle(step) : current;
}

/** Returns the client's exact angle for a step, which its table of eight directions gives without rounding down. */
export function stepAngle({ from, to }: { readonly from: Tile; readonly to: Tile }): number {
  return Math.round(Math.atan2(from.x - to.x, from.y - to.y) * RADIANS_PER_ANGLE) & (FULL_TURN - 1);
}

function stepTurn(state: TurnState): void {
  const gap = (state.orientation - state.rotation) & (FULL_TURN - 1);
  if (gap < TURN_SPEED || gap > FULL_TURN - TURN_SPEED) {
    state.rotation = state.orientation;
    state.turning = false;
    return;
  }
  state.rotation = (state.rotation + (gap > HALF_TURN ? -TURN_SPEED : TURN_SPEED)) & (FULL_TURN - 1);
  state.turning = true;
}

/** Returns the step an actor is taking partway through the tick, with up to two steps a tick. */
export function stepAt(
  start: Tile,
  steps: readonly Tile[],
  progress: number,
): { readonly from: Tile; readonly to: Tile } | null {
  if (steps.length === 0) {
    return null;
  }
  const index = Math.min(Math.floor(progress * steps.length), steps.length - 1);
  return { from: index === 0 ? start : steps[index - 1]!, to: steps[index]! };
}
