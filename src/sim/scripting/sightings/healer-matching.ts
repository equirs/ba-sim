import type { Sighting } from "./sighting";
import type { Healer } from "../../penance/healers/healer";
import { chebyshev, type Tile } from "../../tile";
import { BAR_TICKS } from "./health-bars";
import { RULED_OUT } from "./assignment";
import type { HealthRange } from "./health-range";

const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
// healers walk a tile a tick
const WALK = 1;
// what a healer the player hasn't seen since its spawn costs a pairing per bar reading, as any feeding out of view fits
const UNSEEN = 2;
// how many ticks of age cost a full health healer one bar step, which only settles otherwise even pairings
const AGE_PER_STEP = 200;
// what a poison hit the healer would have taken, though it showed no bar after, costs a pairing
const MISSED_HIT = 5;
// a dead healer stays in view through its death animation, so one first seen dying died up to this many ticks before
const DYING_IN_VIEW = 4;
// what pairing with a healer the kill count says likely died out of view costs
const LIKELY_DEAD = 10;
// what a poison splat off the healer's known timer costs a pairing, as only food on an unpoisoned healer moves it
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
  /** Whether the player has seen the healer since it spawned, so its health is known rather than any food's. */
  readonly seen: boolean;
}

/** Returns the memory of a healer never seen, as fresh from its spawn on the tick. */
export function unseenHealer(spawnTile: Tile, spawnedOn: number): Remembered {
  return {
    position: spawnTile,
    seenOn: spawnedOn,
    bar: null,
    poison: null,
    health: null,
    foods: 0,
    dead: false,
    seen: false,
  };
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
  /** Whether the healer was already dying when first seen. */
  readonly dying?: boolean;
  readonly bars: readonly BarReading[];
  readonly splats: readonly Splat[];
  /** The ticks the healer showed no health bar where the player would see one, so it took no hit in the 10 before. */
  readonly noBars: readonly number[];
}

/** Returns the poison's next hit after the tick. */
export function nextHitAfter({ onTick }: PoisonTiming, tick: number): number {
  return onTick + POISON_INTERVAL * Math.max(1, Math.floor((tick - onTick) / POISON_INTERVAL) + 1);
}

/** Returns the poison's damage on a hit landing on the tick after its timing's, as it drops a level every 5 hits. */
export function damageOn(poison: PoisonTiming, tick: number): number {
  const hits = Math.max(1, Math.floor((tick - poison.onTick) / POISON_INTERVAL));
  const drops = Math.floor((poison.hitsAtLevel + hits - 1) / HITS_PER_POISON_LEVEL);
  return Math.max(0, poison.damage - drops);
}

/**
 * Returns the poison after a splat of the damage on the tick, counting the hits at its level from the timing before
 * when the splat fits it, since some splats go unseen (e.g. under a stack).
 */
export function afterSplat(before: PoisonTiming | null, damage: number, tick: number): PoisonTiming {
  const onTimer = before !== null && tick > before.onTick && (tick - before.onTick) % POISON_INTERVAL === 0;
  if (!onTimer || damageOn(before, tick) !== damage) {
    return { damage, onTick: tick, hitsAtLevel: 1 };
  }
  const hits = before.hitsAtLevel + (tick - before.onTick) / POISON_INTERVAL;
  return { damage, onTick: tick, hitsAtLevel: ((hits - 1) % HITS_PER_POISON_LEVEL) + 1 };
}

export const FOOD_POISON = 4;

/**
 * Returns the poison after food on the tick. Food poisons at 4 from the next hit and keeps a poisoned healer's timer.
 * An unpoisoned healer's next hit stays where its timer last put it (5 ticks after its spawn, or after its poison's
 * last hit), unless the food lands on or after it, which puts it 5 ticks after the food.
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

/** Returns the tick of the healer's next poison hit, or the tick an unpoisoned healer's timer stays at. */
export function nextPoisonTick(poison: PoisonTiming | null, spawnedOn: number, tick: number): number {
  if (poison === null) {
    return spawnedOn + POISON_INTERVAL;
  }
  const next = nextHitAfter(poison, tick);
  return damageOn(poison, next) > 0 ? next : runsOutOn(poison);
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
 * Returns how badly the sighting fits the remembered healer: ruled out if it couldn't have walked there or is dead
 * (e.g. from its poison since it was last seen), else the health bars' misses in bar steps and the poison splats off
 * its timer or level.
 */
export function matchCost(remembered: Remembered, evidence: Evidence, maxHitpoints: number): number {
  const reach = (evidence.fromTick - remembered.seenOn) * WALK + 1;
  if (
    knownDead(remembered, evidence.dying === true ? evidence.fromTick - DYING_IN_VIEW : evidence.fromTick) ||
    chebyshev(remembered.position, evidence.from) > reach
  ) {
    return RULED_OUT;
  }
  const step = maxHitpoints / BAR_STEPS;
  const miss = (bar: BarReading) => Math.abs(expectedHitpoints(remembered, maxHitpoints, bar.tick) - bar.hitpoints);
  const lowest = (tick: number) => maxHitpoints - mostFeedingDamage(tick - remembered.seenOn);
  const tooHurt = (bar: BarReading) => Math.max(0, lowest(bar.tick) - bar.hitpoints);
  const bars = remembered.seen
    ? evidence.bars.reduce((sum, bar) => sum + miss(bar) / step, 0)
    : Math.max(evidence.bars.length, 1) * UNSEEN +
      evidence.bars.reduce((sum, bar) => sum + tooHurt(bar) / step, 0) +
      healthyAndOld(evidence.bars.at(-1), remembered.seenOn, maxHitpoints);
  const { poison } = remembered;
  const offTimer = (tick: number) => poison !== null && (tick - poison.onTick) % POISON_INTERVAL !== 0;
  const offLevel = ({ damage, tick }: Splat) => poison !== null && !offTimer(tick) && damageOn(poison, tick) !== damage;
  const splats = evidence.splats;
  const offSplats =
    splats.filter(({ tick }) => offTimer(tick)).length * OFF_TIMER + splats.filter(offLevel).length * OFF_LEVEL;
  return bars + offSplats + missedHits(poison, evidence.noBars) * MISSED_HIT;
}

/**
 * Returns whether the player knows the healer died by the tick: seen dying, or killed by its poison since it was last
 * seen alive, which a zombie at 0 hitpoints outlives.
 */
export function knownDead({ dead, health, poison }: Remembered, tick: number): boolean {
  const poisoned = health !== null && health.high > 0 && health.high <= poisonDamageBetween(poison, health.tick, tick);
  return dead || poisoned;
}

/**
 * Returns the extra cost of pairing a sighting with each id for the deaths the kill count shows but the player didn't
 * see. The oldest healers not seen since their spawn likely died, as codes feed older healers first.
 */
export function unseenDeathCosts(
  ids: readonly number[],
  remembered: (id: number) => Remembered,
  unseenDeaths: number,
): ReadonlyMap<number, number> {
  const likely = ids.filter((id) => !remembered(id).seen).slice(0, Math.max(0, unseenDeaths));
  return new Map(likely.map((id) => [id, LIKELY_DEAD]));
}

// the most damage feeding deals a healer in its first ticks: a food each tick from the tick after its spawn, and its
// poison's hits
function mostFeedingDamage(ticks: number): number {
  const hits = Math.floor(ticks / POISON_INTERVAL);
  return Math.max(0, ticks - 1) * FOOD_POISON + hits * FOOD_POISON;
}

// the poison's hits whose health bar would still show on a tick the healer showed none
function missedHits(poison: PoisonTiming | null, noBars: readonly number[]): number {
  if (poison === null) {
    return 0;
  }
  const missed = new Set<number>();
  for (const tick of noBars) {
    const last = nextHitAfter(poison, tick) - POISON_INTERVAL;
    if (tick - last < BAR_TICKS && damageOn(poison, last) > 0) {
      missed.add(last);
    }
  }
  return missed.size;
}

// A cost growing with both health and age, so of two healers the player hasn't seen since their spawn, the healthier
// pairs with the younger, as codes feed older healers first.
function healthyAndOld(bar: BarReading | undefined, spawnedOn: number, maxHitpoints: number): number {
  return bar === undefined ? 0 : ((bar.hitpoints / maxHitpoints) * (bar.tick - spawnedOn)) / AGE_PER_STEP;
}

/** Returns the damage the healer's splats on the tick show. */
export function seenDamage(healer: Healer, tick: number): number {
  return healer.hits.filter((hit) => hit.tick === tick).reduce((sum, { amount }) => sum + amount, 0);
}

/**
 * Returns the cost of pairing each sighting with each spawn order, from what the player remembers of each and how many
 * deaths they didn't see.
 */
export function pairingCosts(
  sightings: readonly Sighting[],
  ids: readonly number[],
  max: number,
  { remembered, unseenDeaths }: { remembered: (id: number) => Remembered; unseenDeaths: number },
): number[][] {
  const deaths = unseenDeathCosts(ids, remembered, unseenDeaths);
  const cost = (sighting: Sighting, id: number) =>
    matchCost(remembered(id), sighting.evidence, max) + (deaths.get(id) ?? 0);
  return sightings.map((sighting) => ids.map((id) => cost(sighting, id)));
}
