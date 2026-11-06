import type { EggFlight } from "../sim/cannon/cannon";

const CYCLES_PER_TICK = 30;
// the logged projectile: it starts this many client cycles after the shot, then flies 49 + 5 * distance more
const START_CYCLES = 51;
const BASE_CYCLES = 49;
const CYCLES_PER_TILE = 5;

/** An egg's place in flight, in tile coordinates, with its arc from 0 at the ends to 1 at the middle. */
export interface EggPlace {
  readonly x: number;
  readonly y: number;
  readonly arc: number;
}

/** Returns where the client draws an egg at a time in ticks, or null before it starts and after it lands. */
export function eggPlace({ from, target, firedOn, distance }: EggFlight, ticks: number): EggPlace | null {
  const flown = ((ticks - firedOn) * CYCLES_PER_TICK - START_CYCLES) / (BASE_CYCLES + CYCLES_PER_TILE * distance);
  if (flown < 0 || flown > 1) {
    return null;
  }
  const { x, y } = target.position;
  return {
    x: from.x + (x - from.x) * flown + 0.5,
    y: from.y + (y - from.y) * flown + 0.5,
    arc: Math.sin(flown * Math.PI),
  };
}
