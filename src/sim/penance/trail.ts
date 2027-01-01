import { sameTile, type Tile } from "../tile";

/** A step a penance took on a tick. */
export interface PenanceStep {
  readonly tick: number;
  readonly from: Tile;
  readonly to: Tile;
}

interface Stepping {
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly trail: PenanceStep[];
}

/** Adds the step a penance took this tick, if any, to its trail. */
export function recordStep({ position, previousPosition, trail }: Stepping, tick: number): void {
  if (!sameTile(position, previousPosition)) {
    trail.push({ tick, from: previousPosition, to: position });
  }
}
