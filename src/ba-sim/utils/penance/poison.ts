import type { HealerView } from "../../core/api";
import {
  FOOD_DAMAGE,
  POISON_INTERVAL_TICKS,
  HITS_PER_POISON_LEVEL,
  HEALER_REGEN_INTERVAL_TICKS,
} from "../../mechanics";

const MOST_TICKS = 100;

/**
 * A healer's hitpoints and poison as players can see them, used to predict its death. Poison drops a level every 5
 * hits, counted from when this estimate was made.
 *
 * @category Poison and deaths
 */
export interface PoisonEstimate {
  hitpoints: number;
  /** The damage of the next poison hit, or 0 when not poisoned. */
  poison: number;
  nextHitTick: number;
  /** The hits so far at the current damage. */
  hitsAtLevel: number;
}

/**
 * Returns an estimate from the healer's current health bar and poison.
 *
 * @category Poison and deaths
 */
export function poisonEstimate({ hitpoints, poisonDamage, nextPoisonHitTick }: HealerView): PoisonEstimate {
  return { hitpoints, poison: poisonDamage, nextHitTick: nextPoisonHitTick, hitsAtLevel: 0 };
}

/**
 * Applies the poison hit due on the tick, if any.
 *
 * @category Poison and deaths
 */
export function poisonHit(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 || tick < healer.nextHitTick) {
    return;
  }
  healer.hitpoints -= healer.poison;
  healer.nextHitTick = tick + POISON_INTERVAL_TICKS;
  if (++healer.hitsAtLevel === HITS_PER_POISON_LEVEL) {
    healer.hitsAtLevel = 0;
    healer.poison--;
  }
}

/**
 * Applies a food landing on the tick. Food resets the poison's damage, but a healer that's still poisoned keeps its
 * timer.
 *
 * @category Poison and deaths
 */
export function feedEstimate(healer: PoisonEstimate, tick: number): void {
  if (healer.poison === 0 && tick >= healer.nextHitTick) {
    healer.nextHitTick = tick + POISON_INTERVAL_TICKS;
  }
  healer.hitpoints -= FOOD_DAMAGE;
  healer.poison = FOOD_DAMAGE;
  healer.hitsAtLevel = 0;
}

/**
 * Returns the tick the healer dies on after `fromTick`, or `fromTick` plus 100 ticks if it lives that long. A food
 * lands on each tick in `fedOn`, and `damage` returns any other damage on a tick, e.g. from eggs.
 *
 * @category Poison and deaths
 */
export function deathTick(
  healer: PoisonEstimate,
  fromTick: number,
  damage: (tick: number) => number = () => 0,
  fedOn: readonly number[] = [],
): number {
  const played = { ...healer };
  for (let tick = fromTick + 1; tick <= fromTick + MOST_TICKS; tick++) {
    // a poison hit lands before a food on the same tick, since npcs act before players
    poisonHit(played, tick);
    if (fedOn.includes(tick)) {
      feedEstimate(played, tick);
    }
    played.hitpoints -= damage(tick);
    if (played.hitpoints <= 0) {
      return tick;
    }
  }
  return fromTick + MOST_TICKS;
}

/**
 * Returns the penance's regeneration on the tick as negative damage, e.g. for {@link deathTick}. Doesn't account for
 * blue egg stuns.
 *
 * @category Poison and deaths
 */
export function regenOn({ spawnedOn }: { readonly spawnedOn: number }, tick: number): number {
  const from = spawnedOn + 1;
  return tick > from && (tick - from) % HEALER_REGEN_INTERVAL_TICKS === 0 ? -1 : 0;
}

interface Counted {
  hitpoints: number;
  hitsSinceFood: number;
  foodsEaten: number;
  view: HealerView;
  tick: number;
}

/**
 * Counts healers' hitsplats every tick, as a healer player does.
 *
 * @category Poison and deaths
 */
export interface PoisonTracker {
  /** Counts what landed since the last call. Call this every tick, starting before the first healer spawns. */
  update(tick: number, healers: readonly HealerView[]): void;
  /** Returns the healer's counted hitpoints and poison. Uses its health bar if it wasn't counted from its spawn. */
  estimate(healer: HealerView): PoisonEstimate;
  /** Returns the healer as the player last saw it, e.g. after it walks out of view. */
  lastSeen(id: number): HealerView | undefined;
}

/**
 * Returns a tracker that counts each healer's hitpoints from its foods, poison hits and eggs, along with its poison
 * hits since the last food. Unlike {@link poisonEstimate}, it knows how soon the poison drops a level.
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
        // the guessed spawn orders can swap once more is known, so the count for this one starts over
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
      const { poisonDamage, nextPoisonHitTick } = healer;
      return {
        hitpoints,
        poison: poisonDamage,
        nextHitTick: nextPoisonHitTick,
        hitsAtLevel: hitsSinceFood % HITS_PER_POISON_LEVEL,
      };
    },
  };
}

function fromSpawn(view: HealerView): Counted {
  return { hitpoints: view.maxHitpoints, hitsSinceFood: 0, foodsEaten: 0, view, tick: view.spawnedOn };
}

function fromView(view: HealerView, tick: number): Counted {
  return { hitpoints: view.hitpoints, hitsSinceFood: 0, foodsEaten: view.foodsEaten, view, tick };
}

// a poison hit due since the last tick lands before a food on the same tick, and the food then restarts the count
function countHits(count: Counted, view: HealerView, tick: number): void {
  if (tick <= count.tick) {
    return;
  }
  const last = count.view;
  for (let at = count.tick + 1; at <= tick; at++) {
    count.hitpoints -= regenOn(view, at);
  }
  // hits land every interval and lower the poison level as they add up; several may be due if the healer was out of
  // view
  let poison = last.poisonDamage;
  for (let at = last.nextPoisonHitTick; poison > 0 && at <= tick; at += POISON_INTERVAL_TICKS) {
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
 * Returns whether the healer outlives the tick on its current poison, including regeneration. Judged by the health bar
 * by default.
 *
 * @category Poison and deaths
 */
export function outlivesPoison(
  healer: HealerView,
  nowTick: number,
  tick: number,
  estimate: PoisonEstimate = poisonEstimate(healer),
): boolean {
  return !healer.dying && deathTick(estimate, nowTick, (t) => regenOn(healer, t)) > tick;
}

/**
 * Returns the tick the healer dies on with a food landing on each tick in `fedOn` since its spawn, for a healer player
 * who counts their own foods. This is more precise than the health bar, e.g. it shows that a 12s rp'd on 27.6 after 4
 * foods dies on 42.0. Doesn't count eggs.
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
  const fresh = { hitpoints: maxHitpoints, poison: 0, nextHitTick: spawnedOn + POISON_INTERVAL_TICKS, hitsAtLevel: 0 };
  return deathTick(fresh, spawnedOn, (tick) => regenOn(healer, tick), fedOn);
}
