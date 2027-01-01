import type { PenanceStep } from "../../sim/penance/trail";
import type { Point } from "../camera";
import type { Step } from "./interpolate";

const CYCLES_PER_TICK = 30;
const FINE = 128;
// the client walks 4 fine units a cycle, so a tile takes 32 cycles, but the sim plays one per tick
const WALK = 1 / CYCLES_PER_TICK;
const HURRY = 6 / FINE;
const CATCH_UP = 8 / FINE;
// less than this from a tile's center counts as there
const ARRIVED = 1e-6;

/** Where an npc's model is, and how it's moving. */
export interface NpcMotion {
  readonly at: Point;
  /** The step the model is taking or has just finished, if it's moving. */
  readonly step: Step | null;
  /** The last step the model moved along, even if it has stopped since. */
  readonly lastStep: Step | null;
}

/**
 * An npc's model as the client walks it along the npc's steps. An animation stops the model where it is, and the model
 * then hurries after its npc.
 */
export class NpcWalk {
  private x: number;
  private y: number;
  private moving = false;
  private lastStep: Step | null = null;
  /** The cycles an animation stopped the model for that it has yet to make up. */
  private behind = 0;
  private steps: PenanceStep[] = [];

  constructor(at: Point) {
    this.x = at.x;
    this.y = at.y;
  }

  copy(): NpcWalk {
    const copy = new NpcWalk({ x: this.x, y: this.y });
    copy.moving = this.moving;
    copy.lastStep = this.lastStep;
    copy.behind = this.behind;
    copy.steps = [...this.steps];
    return copy;
  }

  /** Plays a tick up to the progress, with the npc's step that tick. */
  play(step: PenanceStep | undefined, held: (progress: number) => boolean, progress = 1): void {
    if (step !== undefined) {
      this.steps.push(step);
    }
    const cycles = progress * CYCLES_PER_TICK;
    for (let cycle = 0; cycle < cycles; cycle++) {
      this.advance(held(cycle / CYCLES_PER_TICK), Math.min(cycles - cycle, 1));
    }
  }

  get motion(): NpcMotion {
    const { x, y, moving, lastStep } = this;
    return { at: { x, y }, step: moving ? lastStep : null, lastStep };
  }

  private advance(held: boolean, cycles: number): void {
    const step = this.steps[0];
    this.moving = step !== undefined && !held;
    if (step === undefined) {
      this.behind = 0;
      return;
    }
    if (held) {
      this.behind += cycles;
      return;
    }
    this.lastStep = step;
    const distance = this.speed(cycles) * cycles;
    const [x, y] = [step.to.x + 0.5, step.to.y + 0.5];
    this.x = toward(this.x, x, distance);
    this.y = toward(this.y, y, distance);
    if (this.x === x && this.y === y) {
      this.steps.shift();
    }
  }

  // tiles a cycle, using up the cycles the model is behind
  private speed(cycles: number): number {
    const waiting = this.steps.length;
    if (this.behind > 0 && waiting > 1) {
      this.behind -= cycles;
      return CATCH_UP;
    }
    if (waiting > 3) {
      return CATCH_UP;
    }
    return waiting > 2 ? HURRY : WALK;
  }
}

function toward(from: number, to: number, distance: number): number {
  const left = to - from;
  return Math.abs(left) <= distance + ARRIVED ? to : from + Math.sign(left) * distance;
}
