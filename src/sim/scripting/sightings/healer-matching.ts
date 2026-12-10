import { chebyshev, type Tile } from "../../tile";
import type { HealthRange } from "./health-range";

const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
// healers walk a tile a tick
const WALK = 1;
// a pairing the player can rule out, e.g. a healer seen too far from where it could have walked
export const RULED_OUT = 1000;
// what a poison splat off the healer's known poison timer costs a pairing, as only food on an unpoisoned healer moves it
const OFF_TIMER = 20;
// what a poison splat of other damage than the healer's poison should deal costs a pairing
const OFF_LEVEL = 5;
// the health bar's steps, from 1 + 29 * hitpoints / max
const BAR_STEPS = 29;

/**
 * A healer's poison as a player times it from splats and food: the damage, and a tick its hits fall on, 5 ticks apart
 * (a splat's, or the food's for a healer that wasn't poisoned).
 */
export interface PoisonTiming {
  readonly damage: number;
  readonly onTick: number;
  /** The hits at this damage up to the tick, as the damage drops a level every 5 hits. */
  readonly hitsAtLevel: number;
}

/** A health bar reading: the lowest hitpoints that fit it, and its tick. */
export interface BarReading {
  readonly hitpoints: number;
  readonly tick: number;
}

/** What a player remembers of a healer by its spawn order. */
export interface Remembered {
  readonly position: Tile;
  readonly seenOn: number;
  readonly bar: BarReading | null;
  readonly poison: PoisonTiming | null;
  /** The hitpoints the player could tell the healer had when last seen, and the tick. */
  readonly health: (HealthRange & { readonly tick: number }) | null;
  readonly foods: number;
  readonly dead: boolean;
}

/** A poison splat or food a player saw land, in the order seen. */
export type PoisonEvent = (Splat & { readonly kind: "splat" }) | { readonly kind: "food"; readonly tick: number };

/** Returns the poison after the events, from what the player knew of it before them. */
export function replayPoison(
  start: PoisonTiming | null,
  events: readonly PoisonEvent[],
  spawnedOn: number,
): PoisonTiming | null {
  return events.reduce<PoisonTiming | null>(
    (poison, event) =>
      event.kind === "splat" ? afterSplat(poison, event.damage, event.tick) : afterFood(poison, spawnedOn, event.tick),
    start,
  );
}

/** A poison splat a player saw: its damage and tick. */
export interface Splat {
  readonly damage: number;
  readonly tick: number;
}

/** What a player saw of a healer since it came back into view, to tell which one it is. */
export interface Evidence {
  readonly from: Tile;
  readonly fromTick: number;
  readonly bars: readonly BarReading[];
  readonly splats: readonly Splat[];
}

/** Returns the poison's next hit after the tick. */
export function nextHitAfter({ onTick }: PoisonTiming, tick: number): number {
  return onTick + POISON_INTERVAL * Math.max(1, Math.floor((tick - onTick) / POISON_INTERVAL) + 1);
}

/** Returns the poison's damage on a hit landing on the tick after its timing's tick, as it drops a level every 5 hits. */
export function damageOn(poison: PoisonTiming, tick: number): number {
  const hits = Math.max(1, Math.floor((tick - poison.onTick) / POISON_INTERVAL));
  const drops = Math.floor((poison.hitsAtLevel + hits - 1) / HITS_PER_POISON_LEVEL);
  return Math.max(0, poison.damage - drops);
}

/**
 * Returns the poison after a splat of the damage on the tick, counting the hits at its level from the timing before when
 * the splat fits it, since some splats go unseen (e.g. under a stack).
 */
export function afterSplat(before: PoisonTiming | null, damage: number, tick: number): PoisonTiming {
  const onTimer = before !== null && tick > before.onTick && (tick - before.onTick) % POISON_INTERVAL === 0;
  if (!onTimer || damageOn(before, tick) !== damage) {
    return { damage, onTick: tick, hitsAtLevel: 1 };
  }
  const hits = before.hitsAtLevel + (tick - before.onTick) / POISON_INTERVAL;
  return { damage, onTick: tick, hitsAtLevel: ((hits - 1) % HITS_PER_POISON_LEVEL) + 1 };
}

const FOOD_POISON = 4;

/**
 * Returns the poison after food on the tick. Food poisons at 4 from the next hit and keeps a poisoned healer's timer.
 * An unpoisoned healer's next hit stays where its timer last put it (5 ticks after its spawn, or after its poison's last
 * hit), unless the food lands on or after it, which puts it 5 ticks after the food.
 */
export function afterFood(before: PoisonTiming | null, spawnedOn: number, tick: number): PoisonTiming {
  if (before !== null && damageOn(before, nextHitAfter(before, tick)) > 0) {
    // the count starts over from the timer's last hit before the food, which may be after the last splat seen
    return { damage: FOOD_POISON, onTick: nextHitAfter(before, tick) - POISON_INTERVAL, hitsAtLevel: 0 };
  }
  const due = before === null ? spawnedOn + POISON_INTERVAL : runsOutOn(before);
  const onTick = tick >= due ? tick : due - POISON_INTERVAL;
  return { damage: FOOD_POISON, onTick, hitsAtLevel: 0 };
}

// the tick of the poison's first hit that deals nothing, where its timer stays
function runsOutOn(poison: PoisonTiming): number {
  let at = poison.onTick + POISON_INTERVAL;
  while (damageOn(poison, at) > 0) {
    at += POISON_INTERVAL;
  }
  return at;
}

/** Returns the hitpoints a player expects the healer to have on the tick, from its last bar and poison. */
export function expectedHitpoints(remembered: Remembered, maxHitpoints: number, tick: number): number {
  const hitpoints = remembered.bar?.hitpoints ?? maxHitpoints;
  return Math.max(
    0,
    hitpoints - poisonDamageBetween(remembered.poison, remembered.bar?.tick ?? remembered.seenOn, tick),
  );
}

/** Returns the poison's damage on the hits after `from` up to `to`. */
export function poisonDamageBetween(poison: PoisonTiming | null, from: number, to: number): number {
  let damage = 0;
  for (let at = poison === null ? Infinity : nextHitAfter(poison, from); at <= to; at += POISON_INTERVAL) {
    damage += damageOn(poison!, at);
  }
  return damage;
}

/**
 * Returns how badly the sighting fits the remembered healer: ruled out if it couldn't have walked there or is dead,
 * else the health bars' misses in bar steps and the poison splats off its timer or level.
 */
export function matchCost(remembered: Remembered, evidence: Evidence, maxHitpoints: number): number {
  const reach = (evidence.fromTick - remembered.seenOn) * WALK + 1;
  if (remembered.dead || chebyshev(remembered.position, evidence.from) > reach) {
    return RULED_OUT;
  }
  const step = maxHitpoints / BAR_STEPS;
  const bars = evidence.bars.reduce(
    (sum, bar) => sum + Math.abs(expectedHitpoints(remembered, maxHitpoints, bar.tick) - bar.hitpoints) / step,
    0,
  );
  const { poison } = remembered;
  const offTimer = (tick: number) => poison !== null && (tick - poison.onTick) % POISON_INTERVAL !== 0;
  const offLevel = ({ damage, tick }: Splat) => poison !== null && !offTimer(tick) && damageOn(poison, tick) !== damage;
  const splats = evidence.splats;
  return (
    bars + splats.filter(({ tick }) => offTimer(tick)).length * OFF_TIMER + splats.filter(offLevel).length * OFF_LEVEL
  );
}

/**
 * Returns the column picked for each row that makes the costs' sum lowest, each column at most once, or -1 for a row
 * left without one when there are more rows than columns.
 */
export function cheapestAssignment(costs: readonly (readonly number[])[]): number[] {
  const rows = costs.length;
  const columns = costs[0]?.length ?? 0;
  let best: { picks: number[]; total: number } = { picks: Array.from({ length: rows }, () => -1), total: Infinity };
  const picks: number[] = [];
  const taken = new Set<number>();
  const search = (row: number, total: number) => {
    if (total >= best.total) {
      return;
    }
    if (row === rows) {
      best = { picks: [...picks], total };
      return;
    }
    for (let column = 0; column < columns; column++) {
      if (!taken.has(column)) {
        taken.add(column);
        picks.push(column);
        search(row + 1, total + costs[row]![column]!);
        picks.pop();
        taken.delete(column);
      }
    }
    if (rows - row > columns - taken.size) {
      // a row left out costs more than any pairing
      picks.push(-1);
      search(row + 1, total + RULED_OUT * 2);
      picks.pop();
    }
  };
  search(0, 0);
  return best.picks;
}
