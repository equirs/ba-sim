import type { Arc, ProjectileEnd } from "./projectiles";
import type { Tile } from "../../sim/tile";
import type { Point } from "../camera";
import { actorAlong, type PlaceOf } from "./interpolate";

const CYCLES_PER_TICK = 30;
const FINE = 128;
const SLOPE_RADIANS = (2 * Math.PI) / 256;

/** A projectile's path: from a tile to an actor it homes on, between two client cycles. */
export interface ProjectilePath {
  readonly from: Tile;
  readonly target: ProjectileEnd;
  readonly startCycle: number;
  readonly endCycle: number;
  readonly arc: Arc;
}

/** When to place a projectile, and where its target is drawn if not simply along its steps. */
export interface ProjectileTime {
  readonly tick: number;
  readonly progress: number;
  readonly placeOf?: PlaceOf;
}

/** A projectile's place in flight, in tiles, with its height and its velocity in tiles per client cycle. */
export interface ProjectilePlace {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly velocity: { readonly x: number; readonly y: number; readonly height: number };
}

/**
 * Returns where the client draws a projectile partway through a tick, or null before it starts and after it lands. The
 * client aims it at its target's drawn place every cycle, so the path bends after a moving target. Places before this
 * tick use the target's tile at its start, since the sim keeps no older ones.
 */
export function projectilePlace(
  path: ProjectilePath,
  { tick, progress, placeOf = actorAlong }: ProjectileTime,
  groundHeight: (point: Point) => number,
): ProjectilePlace | null {
  const now = (tick + progress) * CYCLES_PER_TICK;
  if (now < path.startCycle || now > path.endCycle) {
    return null;
  }
  const targetAt = (cycle: number): Point => {
    const along = Math.min(Math.max(cycle / CYCLES_PER_TICK - tick, 0), 1);
    return placeOf(path.target, along);
  };
  const projectile = new ClientProjectile(path, groundHeight);
  for (let cycle = path.startCycle; cycle < Math.floor(now); cycle++) {
    projectile.aim(targetAt(cycle), cycle);
    projectile.advance(1);
  }
  projectile.aim(targetAt(Math.floor(now)), Math.floor(now));
  projectile.advance(now - Math.floor(now));
  return projectile.place();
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
    private readonly path: ProjectilePath,
    private readonly groundHeight: (point: Point) => number,
  ) {
    this.source = { x: path.from.x + 0.5, y: path.from.y + 0.5 };
    this.x = this.source.x;
    this.y = this.source.y;
    this.height = groundHeight(this.source) + path.arc.startHeight / FINE;
  }

  aim(target: Point, cycle: number): void {
    const { arc, endCycle } = this.path;
    if (!this.moving) {
      const dx = target.x - this.source.x;
      const dy = target.y - this.source.y;
      const length = Math.hypot(dx, dy) || 1;
      this.x = this.source.x + (dx * arc.startDistance) / FINE / length;
      this.y = this.source.y + (dy * arc.startDistance) / FINE / length;
    }
    const remaining = endCycle + 1 - cycle;
    this.speed.x = (target.x - this.x) / remaining;
    this.speed.y = (target.y - this.y) / remaining;
    this.speed.flat = Math.hypot(this.speed.x, this.speed.y);
    if (!this.moving) {
      this.speed.height = this.speed.flat * Math.tan(arc.slope * SLOPE_RADIANS);
    }
    const targetHeight = this.groundHeight(target) + arc.endHeight / FINE;
    this.acceleration = (2 * (targetHeight - this.height - this.speed.height * remaining)) / (remaining * remaining);
  }

  advance(cycles: number): void {
    this.moving = true;
    this.x += this.speed.x * cycles;
    this.y += this.speed.y * cycles;
    this.height += this.speed.height * cycles + 0.5 * this.acceleration * cycles * cycles;
    this.speed.height += this.acceleration * cycles;
  }

  place(): ProjectilePlace {
    const { x, y, height } = this.speed;
    return { x: this.x, y: this.y, height: this.height, velocity: { x, y, height } };
  }
}
