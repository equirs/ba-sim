import type { HealerView } from "../../core/api";

const FOOD_DAMAGE = 4;
const POISON_INTERVAL = 5;
const HITS_PER_POISON_LEVEL = 5;
const MOST_TICKS = 100;

/**
 * A healer's health bar and poison, as players can see them, to play forward. Poison drops a level every 5 hits, which
 * this counts from when it was made.
 *
 * @category Poison and deaths
 */
export interface PoisonEstimate {
  hitpoints: number;
  poison: number;
  nextHit: number;
  hitsAtLevel: number;
}

/** @category Poison and deaths */
export function poisonEstimate({ estimatedHitpoints, poisonDamage, nextPoisonHit }: HealerView): PoisonEstimate {
  return { hitpoints: estimatedHitpoints, poison: poisonDamage, nextHit: nextPoisonHit, hitsAtLevel: 0 };
}

/**
 * Applies the estimate's poison hit due on the tick, if any.
 *
 * @category Poison and deaths
 */
export function poisonHit(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 || tick < healer.nextHit) {
    return;
  }
  healer.hitpoints -= healer.poison;
  healer.nextHit = tick + POISON_INTERVAL;
  if (++healer.hitsAtLevel === HITS_PER_POISON_LEVEL) {
    healer.hitsAtLevel = 0;
    healer.poison--;
  }
}

/**
 * Applies a food landing on the tick. Food starts the poison over, and keeps the timer of a healer still poisoned.
 *
 * @category Poison and deaths
 */
export function feedEstimate(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 && tick >= healer.nextHit) {
    healer.nextHit = tick + POISON_INTERVAL;
  }
  healer.hitpoints -= FOOD_DAMAGE;
  healer.poison = FOOD_DAMAGE;
  healer.hitsAtLevel = 0;
}

/**
 * Returns the tick the healer dies on after `from`, or `from` plus 100 ticks if it lives that long. `damage` returns
 * any other damage on each tick (e.g. eggs), and a food lands on each tick of `fedOn`.
 *
 * @category Poison and deaths
 */
export function deathTick(
  healer: PoisonEstimate,
  from: number,
  damage: (tick: number) => number = () => 0,
  fedOn: readonly number[] = [],
): number {
  const played = { ...healer };
  for (let tick = from + 1; tick <= from + MOST_TICKS; tick++) {
    // the poison hit lands before a food on the same tick, since npcs act before players
    poisonHit(played, tick);
    if (fedOn.includes(tick)) {
      feedEstimate(played, tick);
    }
    played.hitpoints -= damage(tick);
    if (played.hitpoints <= 0) {
      return tick;
    }
  }
  return from + MOST_TICKS;
}

// a healer regenerates a hitpoint this often from the tick after it spawns
const REGEN_INTERVAL = 100;

/**
 * Returns the healer's regeneration on the tick as negative damage, for {@link deathTick}. Blue egg stuns aren't counted.
 *
 * @category Poison and deaths
 */
export function regenOn({ spawnedOn }: HealerView, tick: number): number {
  const from = spawnedOn + 1;
  return tick > from && (tick - from) % REGEN_INTERVAL === 0 ? -1 : 0;
}

interface Counted {
  hitpoints: number;
  hitsSinceFood: number;
  foodsEaten: number;
  view: HealerView;
  tick: number;
}

/**
 * Counts healers' hitsplats from tick to tick, as a healer player does.
 *
 * @category Poison and deaths
 */
export interface PoisonTracker {
  /** Counts what landed since the last call. Call it every tick from before the first healer spawns. */
  update(tick: number, healers: readonly HealerView[]): void;
  /** Returns the healer's counted hitpoints and poison, or its health bar's if it wasn't counted from its spawn. */
  estimate(healer: HealerView): PoisonEstimate;
  /** Returns the healer as the player last saw it, e.g. once it walks out of view. */
  lastSeen(id: number): HealerView | undefined;
}

/**
 * Returns a tracker of each healer's hitpoints from its foods, poison hits and eggs, and of the poison hits since its
 * last food. Unlike {@link poisonEstimate}, it knows how soon the poison drops a level.
 *
 * @example
 * ```ts
 * import { healerScript } from "ba-sim";
 * import { deathTick, poisonTracker } from "ba-sim/utils/penance";
 * import { eachTick } from "ba-sim/utils/basics";
 * import { feedUpTo } from "ba-sim/utils/healer";
 *
 * export default healerScript({
 *   id: "tracked",
 *   name: "Tracked",
 *   role: "healer",
 *   waves: [1],
 *   *run(h) {
 *     yield* h.stockPoison();
 *     const tracker = poisonTracker();
 *     yield* eachTick(() => tracker.update(h.game.tick, h.game.healers), feedUpTo(h, 1, 3));
 *     const healer = h.game.healer(1);
 *     if (healer !== undefined) {
 *       h.note(`dies on ${deathTick(tracker.estimate(healer), h.game.tick)}`);
 *     }
 *   },
 * });
 * ```
 *
 * @category Poison and deaths
 */
export function poisonTracker(): PoisonTracker {
  const counted = new Map<number, Counted>();
  return {
    update(tick, healers) {
      for (const view of healers) {
        const known = counted.get(view.id);
        // a healer seen under another spawn order now leaves this one to the healer now taken to have it
        const swapped = healers.some((other) => other.id !== view.id && other.sighting === known?.view.sighting);
        const count = known === undefined ? fromSpawn(view) : swapped ? fromView(view, tick) : known;
        countHits(count, view, tick);
        counted.set(view.id, count);
      }
    },
    lastSeen(id) {
      return counted.get(id)?.view;
    },
    estimate(healer) {
      const count = counted.get(healer.id);
      if (count === undefined) {
        return poisonEstimate(healer);
      }
      const { hitpoints, hitsSinceFood } = count;
      const { poisonDamage, nextPoisonHit } = healer;
      return {
        hitpoints,
        poison: poisonDamage,
        nextHit: nextPoisonHit,
        hitsAtLevel: hitsSinceFood % HITS_PER_POISON_LEVEL,
      };
    },
  };
}

function fromSpawn(view: HealerView): Counted {
  return { hitpoints: view.maxHitpoints, hitsSinceFood: 0, foodsEaten: 0, view, tick: view.spawnedOn };
}

function fromView(view: HealerView, tick: number): Counted {
  return { hitpoints: view.estimatedHitpoints, hitsSinceFood: 0, foodsEaten: view.foodsEaten, view, tick };
}

// a poison hit due since the last tick lands before a food on the same tick, which then starts the count over
function countHits(count: Counted, view: HealerView, tick: number): void {
  if (tick <= count.tick) {
    return;
  }
  const last = count.view;
  for (let at = count.tick + 1; at <= tick; at++) {
    count.hitpoints -= regenOn(view, at);
  }
  // hits land every interval, more than one since a healer was last seen, and the level drops as they count
  let poison = last.poisonDamage;
  for (let at = last.nextPoisonHit; poison > 0 && at <= tick; at += POISON_INTERVAL) {
    count.hitpoints -= poison;
    if (++count.hitsSinceFood % HITS_PER_POISON_LEVEL === 0) {
      poison--;
    }
  }
  if (view.foodsEaten > count.foodsEaten) {
    count.hitpoints -= FOOD_DAMAGE * (view.foodsEaten - count.foodsEaten);
    count.hitsSinceFood = 0;
    count.foodsEaten = view.foodsEaten;
  }
  count.hitpoints -= last.eggHits.filter(({ landsOn }) => landsOn <= tick).reduce((sum, { damage }) => sum + damage, 0);
  count.view = view;
  count.tick = tick;
}

/**
 * Returns whether the healer outlives the tick on its poison alone, with regeneration, from the health bar by default.
 *
 * @category Poison and deaths
 */
export function outlivesPoison(
  healer: HealerView,
  now: number,
  tick: number,
  estimate: PoisonEstimate = poisonEstimate(healer),
): boolean {
  return !healer.dying && deathTick(estimate, now, (t) => regenOn(healer, t)) > tick;
}

/**
 * Returns the tick the healer dies on, played from its spawn with a food landing on each tick of `fedOn`, as a healer
 * player who counts their own foods knows it. It beats the health bar, e.g. it tells a 12s rp'd on 27.6 after 4 foods
 * dies on 42.0. Eggs aren't counted.
 *
 * @example
 * ```ts
 * const twelve = d.game.healer(2);
 * if (twelve !== undefined) {
 *   d.note(`dies on ${deathFromFoods(twelve, [23, 24, 25, 26, 46])}`);
 * }
 * ```
 */
export function deathFromFoods(healer: HealerView, fedOn: readonly number[]): number {
  const { spawnedOn, maxHitpoints } = healer;
  const fresh = { hitpoints: maxHitpoints, poison: 0, nextHit: spawnedOn + POISON_INTERVAL, hitsAtLevel: 0 };
  return deathTick(fresh, spawnedOn, (tick) => regenOn(healer, tick), fedOn);
}
