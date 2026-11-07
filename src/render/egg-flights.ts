import type { EggFlight } from "../sim/cannon/cannon";
import type { Point } from "./camera";
import { actorAlong } from "./interpolate";

const CYCLES_PER_TICK = 30;
const FINE = 128;
// the logged projectile: it starts this many client cycles after the shot, then flies 49 + 5 * distance more
const START_CYCLES = 51;
const BASE_CYCLES = 49;
const CYCLES_PER_TILE = 5;
// The server's projectile settings, which logs don't record yet, so these stand in: heights above the ground at the
// launcher and the target in fine units, the starting slope in 256ths of a turn, and the start's distance from the
// launcher in fine units.
const START_HEIGHT = 110;
const END_HEIGHT = 60;
const SLOPE = 24;
const START_DISTANCE = 0;
const SLOPE_RADIANS = (2 * Math.PI) / 256;

/** An egg's place in flight, in tiles, with its height and its velocity in tiles per client cycle. */
export interface EggPlace {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly velocity: { readonly x: number; readonly y: number; readonly height: number };
}

/** Returns the client cycles a shot's egg starts and ends its flight on. */
export function flightCycles({ firedOn, distance }: EggFlight): { readonly start: number; readonly end: number } {
  const start = firedOn * CYCLES_PER_TICK + START_CYCLES;
  return { start, end: start + BASE_CYCLES + CYCLES_PER_TILE * distance };
}

/**
 * Returns where the client draws an egg partway through a tick, or null before it starts and after it lands. The client
 * aims the egg at its target's drawn place every cycle, so the path bends after a moving target. Places before this
 * tick use the target's tile at its start, since the sim keeps no older ones.
 */
export function eggPlace(
  flight: EggFlight,
  { tick, progress }: { readonly tick: number; readonly progress: number },
  groundHeight: (point: Point) => number,
): EggPlace | null {
  const { start, end } = flightCycles(flight);
  const now = (tick + progress) * CYCLES_PER_TICK;
  if (now < start || now > end) {
    return null;
  }
  const targetAt = (cycle: number): Point => {
    const along = Math.min(Math.max(cycle / CYCLES_PER_TICK - tick, 0), 1);
    return actorAlong(flight.target, along);
  };
  const egg = new ClientProjectile(flight, groundHeight, end);
  for (let cycle = start; cycle < Math.floor(now); cycle++) {
    egg.aim(targetAt(cycle), cycle);
    egg.advance(1);
  }
  egg.aim(targetAt(Math.floor(now)), Math.floor(now));
  egg.advance(now - Math.floor(now));
  return egg.place();
}

/** A port of the client's projectile, with heights in tiles and up as positive. */
class ClientProjectile {
  private x: number;
  private y: number;
  private height: number;
  private moving = false;
  private speed = { x: 0, y: 0, height: 0, flat: 0 };
  private acceleration = 0;
  private readonly source: Point;

  constructor(
    { from }: EggFlight,
    private readonly groundHeight: (point: Point) => number,
    private readonly endCycle: number,
  ) {
    this.source = { x: from.x + 0.5, y: from.y + 0.5 };
    this.x = this.source.x;
    this.y = this.source.y;
    this.height = groundHeight(this.source) + START_HEIGHT / FINE;
  }

  aim(target: Point, cycle: number): void {
    if (!this.moving) {
      const dx = target.x - this.source.x;
      const dy = target.y - this.source.y;
      const length = Math.hypot(dx, dy) || 1;
      this.x = this.source.x + (dx * START_DISTANCE) / FINE / length;
      this.y = this.source.y + (dy * START_DISTANCE) / FINE / length;
    }
    const remaining = this.endCycle + 1 - cycle;
    this.speed.x = (target.x - this.x) / remaining;
    this.speed.y = (target.y - this.y) / remaining;
    this.speed.flat = Math.hypot(this.speed.x, this.speed.y);
    if (!this.moving) {
      this.speed.height = this.speed.flat * Math.tan(SLOPE * SLOPE_RADIANS);
    }
    const targetHeight = this.groundHeight(target) + END_HEIGHT / FINE;
    this.acceleration = (2 * (targetHeight - this.height - this.speed.height * remaining)) / (remaining * remaining);
  }

  advance(cycles: number): void {
    this.moving = true;
    this.x += this.speed.x * cycles;
    this.y += this.speed.y * cycles;
    this.height += this.speed.height * cycles + 0.5 * this.acceleration * cycles * cycles;
    this.speed.height += this.acceleration * cycles;
  }

  place(): EggPlace {
    const { x, y, height } = this.speed;
    return { x: this.x, y: this.y, height: this.height, velocity: { x, y, height } };
  }
}
