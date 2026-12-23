import type { Arrow } from "../../sim/items/items";
import type { Shot, ShotEnd } from "../../sim/combat/shots";
import type { Tile } from "../../sim/tile";

const CYCLES_PER_TICK = 30;

/** The projectiles the client draws for attacks, named by what fires them. */
export type ProjectileGraphic = Arrow | "venator" | "venator-bounce" | "msb-spec" | "dart" | "ranger-arrow";

/**
 * The server's settings for a projectile's arc. Heights and distances are in fine units (128 a tile), and the slope is
 * in 256ths of a turn.
 */
export interface Arc {
  readonly startHeight: number;
  readonly endHeight: number;
  readonly slope: number;
  readonly startDistance: number;
}

/** An actor a projectile homes on, or leaves from. */
export type ProjectileEnd = ShotEnd;

/** A projectile the client draws from a tile to an actor, between two client cycles (30 a tick). */
export interface Projectile {
  readonly graphic: ProjectileGraphic;
  readonly from: Tile;
  readonly target: ProjectileEnd;
  readonly startCycle: number;
  readonly endCycle: number;
  readonly arc: Arc;
}

// every arrow, BA's and the penance rangers', has one arc and flies 5 + 5 * distance cycles from 41 cycles after the
// attack tick starts
const ARROW_ARC: Arc = { startHeight: 163, endHeight: 146, slope: 15, startDistance: 11 };
const ARROW: Path = { start: 41, cycles: { base: 5, perTile: 5 }, arc: ARROW_ARC };
// the dark bow's arrows leave together on flatter and steeper arcs, the second flying 14 + 10 * distance
const DARK_BOW: readonly Path[] = [
  { ...ARROW, arc: { ...ARROW_ARC, slope: 5 } },
  { ...ARROW, cycles: { base: 14, perTile: 10 }, arc: { ...ARROW_ARC, slope: 25 } },
];
// the venator's arrow starts 31 cycles in and flies 15 + 2 * distance, and each bounce starts as the one before ends
// and flies 15 on a flat arc
const VENATOR: Path = {
  start: 31,
  cycles: { base: 15, perTile: 2 },
  arc: { startHeight: 156, endHeight: 146, slope: 255, startDistance: 11 },
};
const BOUNCE_ARC: Arc = { startHeight: 127, endHeight: 127, slope: 127, startDistance: 0 };
const BOUNCE_CYCLES = 15;
// the msb spec's arrows start 20 and 50 cycles in and fly 13 and 3 at 1 tile. How they scale with distance is a
// stand-in, which keeps the second landing 20 cycles after the first
const MSB_SPEC: readonly Path[] = [
  { start: 20, cycles: { base: 8, perTile: 5 }, arc: ARROW_ARC },
  { start: 50, cycles: { base: -2, perTile: 5 }, arc: ARROW_ARC },
];
// the blowpipe's dart starts 32 cycles in and flies 5 * distance; its arc is a stand-in
const DART: Path = { start: 32, cycles: { base: 0, perTile: 5 }, arc: ARROW_ARC };

/** When a projectile leaves, in client cycles after its attack tick starts, how long it flies, and its arc. */
interface Path {
  readonly start: number;
  readonly cycles: { readonly base: number; readonly perTile: number };
  readonly arc: Arc;
}

const cache = new WeakMap<Shot, readonly Projectile[]>();

/** Returns the projectiles the client draws for the shot, with their timings and arcs. */
export function projectilesOf(shot: Shot): readonly Projectile[] {
  let flights = cache.get(shot);
  if (flights === undefined) {
    flights = flightsOf(shot);
    cache.set(shot, flights);
  }
  return flights;
}

function flightsOf(shot: Shot): Projectile[] {
  switch (shot.kind) {
    case "arrow":
      return [arrowProjectile(shot.arrow, shot)];
    case "dark-bow":
      return darkBowProjectiles(shot.arrow, shot, shot.arrows);
    case "msb-spec":
      return msbSpecProjectiles(shot, shot.arrows);
    case "dart":
      return [dartProjectile(shot)];
    case "venator":
      return venatorProjectiles(shot, shot.bounces);
  }
}

/** Returns the arrow a bow fires, which the penance rangers' arrows share. */
function arrowProjectile(graphic: Arrow | "ranger-arrow", shot: Shot): Projectile {
  return flight(graphic, shot, ARROW);
}

/** Returns the dark bow's arrows, one per arrow worn. */
function darkBowProjectiles(graphic: Arrow, shot: Shot, arrows: number): Projectile[] {
  return DARK_BOW.slice(0, arrows).map((path) => flight(graphic, shot, path));
}

/** Returns the magic shortbow (i) spec's arrows, one per arrow worn. */
function msbSpecProjectiles(shot: Shot, arrows: number): Projectile[] {
  return MSB_SPEC.slice(0, arrows).map((path) => flight("msb-spec", shot, path));
}

function dartProjectile(shot: Shot): Projectile {
  return flight("dart", shot, DART);
}

/** Returns the venator's arrow, and its bounces between the npcs it reaches in turn. */
function venatorProjectiles(shot: Shot, bounces: readonly ProjectileEnd[]): Projectile[] {
  const arrow = flight("venator", shot, VENATOR);
  const flights = [arrow];
  let from = shot.target;
  for (const target of bounces) {
    const start = flights.at(-1)!.endCycle;
    flights.push({
      graphic: "venator-bounce",
      from: from.position,
      target,
      startCycle: start,
      endCycle: start + BOUNCE_CYCLES,
      arc: BOUNCE_ARC,
    });
    from = target;
  }
  return flights;
}

function flight(graphic: ProjectileGraphic, { from, target, distance, tick }: Shot, path: Path): Projectile {
  const { start, cycles, arc } = path;
  const startCycle = tick * CYCLES_PER_TICK + start;
  return { graphic, from, target, startCycle, endCycle: startCycle + cycles.base + cycles.perTile * distance, arc };
}
