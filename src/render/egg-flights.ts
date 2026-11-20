import type { EggFlight } from "../sim/cannon/cannon";
import type { Arc } from "../sim/projectiles";
import type { Point } from "./camera";
import { projectilePlace, type ProjectilePath, type ProjectilePlace } from "./projectile-path";

const CYCLES_PER_TICK = 30;
// the logged projectile: it starts this many client cycles after the shot, then flies 49 + 5 * distance more
const START_CYCLES = 51;
const BASE_CYCLES = 49;
const CYCLES_PER_TILE = 5;
// every logged egg (129, 2026-11-19)
const EGG_ARC: Arc = { startHeight: 128, endHeight: 124, slope: 16, startDistance: 64 };

/** Returns the client cycles a shot's egg starts and ends its flight on. */
export function flightCycles({ firedOn, distance }: EggFlight): { readonly start: number; readonly end: number } {
  const start = firedOn * CYCLES_PER_TICK + START_CYCLES;
  return { start, end: start + BASE_CYCLES + CYCLES_PER_TILE * distance };
}

/** Returns where the client draws an egg partway through a tick, or null before it starts and after it lands. */
export function eggPlace(
  flight: EggFlight,
  time: { readonly tick: number; readonly progress: number },
  groundHeight: (point: Point) => number,
): ProjectilePlace | null {
  return projectilePlace(eggPath(flight), time, groundHeight);
}

function eggPath(flight: EggFlight): ProjectilePath {
  const { start, end } = flightCycles(flight);
  return { from: flight.from, target: flight.target, startCycle: start, endCycle: end, arc: EGG_ARC };
}
