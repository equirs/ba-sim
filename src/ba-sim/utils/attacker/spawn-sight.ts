import type { AttackerApi, Tile } from "../../core/api";
import { waveTick } from "../../core/time";
import type { OffLimits } from "./off-limits";
import { tilesBySteps } from "./tiles-by-steps";
import { SPAWN_INTERVAL_TICKS } from "../../mechanics";

// the tiles a run covers in a tick
const RUN_STEPS = 2;
// the first call's healer spawns, which always come on time, unlike the reserves after them
const FIRST_CALL_SPAWNS = [6.0, 12.0, 18.0, 24.0];
// wave 1's healers die to one food, so it doesn't matter who they target
const SPAWN_SIGHT_FROM_WAVE = 2;
// a fresh healer picks on its spawn tick or the next
const PICK_TICKS = 1;
// the tick of the click that leaves, and one to spare
const LEAVE_SLACK = 2;
// how far out of the spawn's sight a player may be; farther counts as no way out in time
const MOST_STEPS_OUT = 6;

/**
 * Holds for the tiles the healer spawn sees while healers are still to spawn, since a fresh healer picks a target among
 * the players its spawn sees. In the first call, a tile is allowed while the player can still run out of the sight
 * before the next spawn picks, since those spawns come on time.
 *
 * @category Staying out of sight
 */
export const inSpawnSight: OffLimits = (a, at, ticksAhead) => {
  if (!healersToPick(a) || !a.game.healerSpawnCanSee(at)) {
    return false;
  }
  const then = a.tick + ticksAhead;
  const next = FIRST_CALL_SPAWNS.map(waveTick).find((spawn) => spawn + PICK_TICKS >= then);
  return next === undefined || !leavesInTime(a, at, next - then);
};

/**
 * Holds for the tiles the healer spawn sees when a healer can spawn: at any spawn check while healers are still to
 * come. Between checks, a tile is allowed while the player can still run out of the sight before the next one. Fights
 * keep off these tiles by default. On wave 1 every tile is allowed.
 *
 * @category Staying out of sight
 */
export const inSightAtSpawnChecks: OffLimits = (a, at, ticksAhead) => {
  if (a.game.wave < SPAWN_SIGHT_FROM_WAVE || !healersToPick(a) || !a.game.healerSpawnCanSee(at)) {
    return false;
  }
  const then = a.tick + ticksAhead;
  // a healer from the last check may still pick
  let check = a.game.nextSpawnCheckTick - SPAWN_INTERVAL_TICKS;
  while (check + PICK_TICKS < then) {
    check += SPAWN_INTERVAL_TICKS;
  }
  return !leavesInTime(a, at, check - then);
};

// Whether a healer is still to spawn, or may have spawned out of view on the last check and still pick. Reserves the
// plan doesn't expect count too, until the message that all healers were killed.
function healersToPick({ game, tick }: AttackerApi): boolean {
  const lastCheck = game.nextSpawnCheckTick - SPAWN_INTERVAL_TICKS;
  const toPick = game.healersOut < game.healersTotal || tick <= lastCheck + PICK_TICKS;
  return toPick && game.healersKilled < game.healersTotal;
}

function leavesInTime(a: AttackerApi, at: Tile, ticks: number): boolean {
  return ticks >= ticksOutOfSight(a, at) + LEAVE_SLACK;
}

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
  for (const { at, steps } of tilesBySteps(a, from, MOST_STEPS_OUT)) {
    if (!a.game.healerSpawnCanSee(at)) {
      return steps;
    }
  }
  return Infinity;
}

/**
 * Returns an `OffLimits` for the healer spawn's sight before the time, e.g. 30.0 for the first call.
 *
 * @category Staying out of sight
 */
export function inSpawnSightBefore(time: number): OffLimits {
  return (a, at, ticksAhead) => a.tick + ticksAhead < waveTick(time) && inSpawnSight(a, at, ticksAhead);
}
