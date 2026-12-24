import type { AttackerApi, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { waveTick } from "../../core/time";
import type { OffLimits } from "./off-limits";

// the tiles a run covers in a tick
const RUN_STEPS = 2;
// the first call's healer spawns, which always come on time, unlike the reserves after them
const FIRST_CALL_SPAWNS = [6.0, 12.0, 18.0, 24.0];
// a fresh healer picks on its spawn tick or the next
const PICK_TICKS = 1;
// the tick of the click that leaves, and one to spare
const LEAVE_SLACK = 2;
// how far out of the spawn's sight a player may be; farther counts as no way out in time
export const MOST_STEPS_OUT = 6;

/**
 * Holds for the tiles the healer spawn sees while healers are still to spawn, since a fresh healer picks a target among
 * the players its spawn sees. In the first call, a tile is allowed while the player can still run out of the sight
 * before the next spawn picks, since those spawns come on time.
 *
 * @category Staying out of sight
 */
export const inSpawnSight: OffLimits = (a, at, ticksAhead) => {
  if (a.game.healersOut >= a.game.healersTotal || !a.game.healerSpawnCanSee(at)) {
    return false;
  }
  const then = a.tick + ticksAhead;
  const next = FIRST_CALL_SPAWNS.map(waveTick).find((spawn) => spawn + PICK_TICKS >= then);
  return next === undefined || next - then < ticksOutOfSight(a, at) + LEAVE_SLACK;
};

// The ticks a run takes from the tile to the nearest walkable tile out of the spawn's sight, by a search over walkable
// tiles. Kept per wave, since each wave's arena and healer spawn never change.
function ticksOutOfSight(a: AttackerApi, at: Tile): number {
  const known = stepsOut.get(a.game.wave) ?? new Map<string, number>();
  stepsOut.set(a.game.wave, known);
  const key = `${at.x},${at.y}`;
  if (!known.has(key)) {
    known.set(key, searchStepsOut(a, at));
  }
  return Math.ceil(known.get(key)! / RUN_STEPS);
}

const stepsOut = new Map<number, Map<string, number>>();

function searchStepsOut(a: AttackerApi, from: Tile): number {
  const walkable = (t: Tile) => a.game.isWalkable(t);
  const key = (t: Tile) => `${t.x},${t.y}`;
  const seen = new Set([key(from)]);
  let edge = [from];
  for (let steps = 1; steps <= MOST_STEPS_OUT; steps++) {
    const next = edge.flatMap((t) => stepsFrom(t, walkable)).filter((t) => !seen.has(key(t)) && seen.add(key(t)));
    if (next.some((t) => !a.game.healerSpawnCanSee(t))) {
      return steps;
    }
    edge = next;
  }
  return Infinity;
}

// the walkable tiles a step reaches, diagonals only past 2 walkable sides
function stepsFrom({ x, y }: Tile, walkable: (t: Tile) => boolean): Tile[] {
  const steps: Tile[] = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      const to = tile(x + dx, y + dy);
      const sides = dx === 0 || dy === 0 || (walkable(tile(x + dx, y)) && walkable(tile(x, y + dy)));
      if ((dx !== 0 || dy !== 0) && sides && walkable(to)) {
        steps.push(to);
      }
    }
  }
  return steps;
}

/** Returns the tiles at the chebyshev distance around the tile. */
export function ringAround({ x, y }: Tile, radius: number): Tile[] {
  const ring: Tile[] = [];
  for (let d = -radius; d <= radius; d++) {
    ring.push(tile(x + d, y - radius), tile(x + d, y + radius));
    if (Math.abs(d) < radius) {
      ring.push(tile(x - radius, y + d), tile(x + radius, y + d));
    }
  }
  return ring;
}

/**
 * Returns an `OffLimits` for the healer spawn's sight before the time, e.g. 30.0 for the first call.
 *
 * @category Staying out of sight
 */
export function inSpawnSightBefore(time: number): OffLimits {
  return (a, at, ticksAhead) => a.tick + ticksAhead < waveTick(time) && inSpawnSight(a, at, ticksAhead);
}
