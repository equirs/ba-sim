import type { GameView, HealerView, ItemKind, PlayerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { deathTick, feedEstimate, poisonEstimate, poisonHit, type PoisonEstimate, type PoisonTracker } from "./poison";
import { typedTime } from "../wave-end/wave-end";
import { SPAWN_INTERVAL_TICKS } from "../../mechanics";
import { healerHeading } from "./healer-targets";

const MOST_FOODS = 8;
// matches how far ahead poison.ts predicts a death
const MOST_TICKS = 100;

/** The ticks a healer should die between: later than `after`, up to and including `by`. */
export interface DeathWindow {
  readonly after: number;
  readonly by: number;
}

// when the healer dies after `foods` foods, one a tick once the delay is over, counting the poison hits before them
function deathAfterFoods(start: PoisonEstimate, foods: number, now: number, delay = 0): number {
  const played = { ...start };
  for (let tick = now + 1; tick <= now + delay; tick++) {
    poisonHit(played, tick);
    if (played.hitpoints <= 0) {
      return tick;
    }
  }
  for (let food = 1; food <= foods; food++) {
    feedEstimate(played, now + delay + food);
  }
  return deathTick(played, now + delay + foods);
}

/**
 * Returns how many foods, one a tick from the next tick, make the healer die in the window, or null if no number does.
 * Judged by the health bar.
 *
 * @example
 * ```ts
 * // the 18s must die by 60.0 for the 60s to spawn on time, but not by 54.0
 * const eighteen = d.game.healer(3);
 * const foods = eighteen === undefined ? null : foodsToDieIn(eighteen, { after: 90, by: 100 }, d.game.tick);
 * ```
 */
export function foodsToDieIn(healer: HealerView, window: DeathWindow, now: number): number | null {
  for (let foods = 0; foods <= MOST_FOODS; foods++) {
    const death = deathAfterFoods(poisonEstimate(healer), foods, now);
    if (death <= window.after) {
      return null;
    }
    if (death <= window.by) {
      return foods;
    }
  }
  return null;
}

/**
 * Returns the tick the healer dies on after `foods` foods, one a tick once `delayTicks` pass, e.g. for a chase.
 * Returns Infinity if it survives. Judged by the health bar.
 *
 * @category Poison and deaths
 */
export function deathTickAfter(healer: HealerView, foods: number, nowTick: number, delayTicks = 0): number {
  return deathAfterEstimate(poisonEstimate(healer), foods, nowTick, delayTicks);
}

/**
 * Returns the fewest foods, at least 1, that make poison kill the healer by the goal tick. Returns `most` if no smaller
 * number does.
 *
 * @example
 * ```ts
 * // the 30s's code foods for a 69.0 end, at most 4
 * const thirty = d.game.healer(5);
 * const foods = thirty === undefined ? 0 : foodsToDieBy(thirty, 4, d.game.tick, waveTick(69.0));
 * ```
 */
export function foodsToDieBy(healer: HealerView, most: number, now: number, goal: number): number {
  for (let foods = 1; foods < most; foods++) {
    if (deathTickAfter(healer, foods, now) <= goal) {
      return foods;
    }
  }
  return most;
}

/**
 * Returns the death tick like {@link deathTickAfter}, but from an estimate, e.g. a tracker's.
 *
 * @example
 * ```ts
 * const tracker = poisonTracker();
 * const estimate = estimates(d, tracker);
 * const deaths = d.game.healers.map((healer) => deathAfterEstimate(estimate(healer), 0, d.game.tick));
 * ```
 */
export function deathAfterEstimate(start: PoisonEstimate, foods: number, now: number, delay = 0): number {
  const death = deathAfterFoods(start, foods, now, delay);
  return death >= now + delay + foods + MOST_TICKS ? Infinity : death;
}

/**
 * Returns the ticks that the healers yet to spawn come out on, in spawn order. `deathTicks` has the death tick of every
 * living healer, including ones out of view, with Infinity for one that survives. Each spawn check brings out one
 * healer if fewer than `healersAtOnce` are alive. This assumes that checks stay 10 ticks apart, so a stall throws it
 * off. Infinity marks a healer that doesn't spawn within 100 ticks.
 *
 * @example
 * ```ts
 * const living = d.game.healers.filter(({ dying }) => !dying);
 * const deaths = [...living.map((healer) => deathTickAfter(healer, 0, d.game.tick)), ...unseenDeathTicks(d)];
 * const [next] = spawnTicks(d.game, deaths);
 * ```
 *
 * @category Healer spawns
 */
export function spawnTicks(game: GameView, deathTicks: readonly number[]): number[] {
  const left = game.healersToSpawn;
  // every healer spawned on a check, so any spawn tick gives the timing of the checks
  const phase = game.healers[0]?.spawnedOn ?? game.lastSeenHealer(1)?.healer.spawnedOn ?? 0;
  const untilCheck = (((phase - game.tick) % SPAWN_INTERVAL_TICKS) + SPAWN_INTERVAL_TICKS) % SPAWN_INTERVAL_TICKS;
  const spawns: number[] = [];
  let check = game.tick + (untilCheck === 0 ? SPAWN_INTERVAL_TICKS : untilCheck);
  for (; spawns.length < left && check <= game.tick + MOST_TICKS; check += SPAWN_INTERVAL_TICKS) {
    const alive = deathTicks.length + spawns.length - deathTicks.filter((death) => death <= check).length;
    if (alive < game.healersAtOnce) {
      spawns.push(check);
    }
  }
  return [...spawns, ...Array.from({ length: left - spawns.length }, () => Infinity)];
}

/**
 * Returns the ticks that the living healers out of view die on without more food, based on their poison when last seen.
 * One the player never saw counts as surviving. If more were last seen alive than there are now, the ones that would
 * die soonest count as dead.
 *
 * @example
 * ```ts
 * const outOfView = unseenDeathTicks(d).length;
 * ```
 *
 * @category Poison and deaths
 */
export function unseenDeathTicks(p: PlayerApi, tracker?: PoisonTracker): number[] {
  const estimate = estimates(p, tracker);
  const visible = new Set(p.game.healers.map(({ id }) => id));
  const living = p.game.healers.filter(({ dying }) => !dying).length;
  const count = p.game.healersOut - p.game.healersKilled - living;
  const deaths: number[] = [];
  for (let id = 1; id <= p.game.healersOut && count > 0; id++) {
    const seen = visible.has(id) ? undefined : p.game.lastSeenHealer(id);
    if (!visible.has(id) && seen === undefined) {
      deaths.push(Infinity);
    } else if (seen !== undefined && !seen.healer.dying) {
      deaths.push(deathAfterEstimate(estimate(seen.healer), 0, seen.seenOn));
    }
  }
  return deaths.sort((a, b) => b - a).slice(0, Math.max(count, 0));
}

/**
 * Returns the tick the next healer spawns on if the living ones get no more food, or Infinity if none spawns within 100
 * ticks. Healers out of view count as they were last seen. Like {@link spawnTicks}, this assumes no stalls.
 *
 * @example
 * ```ts
 * const late = nextHealerSpawnTick(d) > waveTick(54.0);
 * ```
 *
 * @category Healer spawns
 */
export function nextHealerSpawnTick(p: PlayerApi, tracker?: PoisonTracker): number {
  const estimate = estimates(p, tracker);
  const living = p.game.healers.filter(({ dying }) => !dying);
  const deaths = living.map((healer) => deathAfterEstimate(estimate(healer), 0, p.game.tick));
  return spawnTicks(p.game, [...deaths, ...unseenDeathTicks(p, tracker)])[0] ?? Infinity;
}

/**
 * Returns a function that estimates a healer's hitpoints and poison, from the tracker after updating it to this tick,
 * or from the health bar without one.
 *
 * @example
 * ```ts
 * const tracker = poisonTracker();
 * const estimate = estimates(d, tracker);
 * const deaths = d.game.healers.map((healer) => deathAfterEstimate(estimate(healer), 0, d.game.tick));
 * ```
 */
export function estimates(p: PlayerApi, tracker?: PoisonTracker): (healer: HealerView) => PoisonEstimate {
  if (tracker === undefined) {
    return poisonEstimate;
  }
  // the tracker's own update for this tick may run after the steps read it
  tracker.update(p.game.tick, p.game.healers);
  return (healer) => tracker.estimate(healer);
}

/**
 * The reserve spawns that a strat aims for, and the foods its code gives in the current call.
 *
 * @category Healer codes
 */
export interface ReserveGoal {
  /** The tick each healer yet to spawn should come out on, by spawn order, e.g. 70 for wave 10's 5th, the 42s. */
  readonly spawnOn: Readonly<Record<number, number>>;
  /** The healers the player may feed, and the foods the code gives each. Plans avoid foods beyond those if possible. */
  readonly code: Readonly<Record<number, number>>;
  /** The healer that takes foods beyond the code first, e.g. W9's 18s when the 6s wandered off. */
  readonly standIn?: number;
  /** The most checks late, added up over the reserves, that are still worth feeding for. No limit by default. */
  readonly mostOff?: number;
  /**
   * Returns how many of the called foods to save for later, none by default. Plans that would need them are ruled out.
   */
  readonly kept?: () => number;
}

/**
 * Returns the friends chat calls for reserves that will spawn later than the goal's ticks, e.g. "54sp" for a 48s at
 * 54.0. These give the team a heads up.
 *
 * @example
 * ```ts
 * const goal = { spawnOn: { 5: 70, 6: 80 }, code: {} };
 * lateReserveCalls(goal, (id) => (id === 6 ? 90 : 70)).forEach((call) => d.chat(call));
 * ```
 */
export function lateReserveCalls(goal: ReserveGoal, spawnTick: (healerId: number) => number): string[] {
  return Object.entries(goal.spawnOn).flatMap(([id, onTime]) => {
    const spawn = spawnTick(Number(id));
    return Number.isFinite(spawn) && spawn > onTime ? [`${typedTime(spawn)}sp`] : [];
  });
}

/** The foods for each healer by id, and how many checks off the goal's ticks the reserves would spawn. */
export interface ReservePlan {
  readonly foods: ReadonlyMap<number, number>;
  readonly checksOff: number;
}

// a reserve that doesn't spawn within 100 ticks counts as this many checks off
const NEVER_CHECKS = 10;
const MOST_PLANNED_FOODS = 5;

/**
 * Returns how many checks off the goal's ticks the reserves would spawn, added up, if each living healer eats the given
 * foods, one a tick from the next tick. A tracker makes this more precise than health bars.
 */
export function checksOff(
  p: PlayerApi,
  goal: ReserveGoal,
  foods: ReadonlyMap<number, number>,
  tracker?: PoisonTracker,
): number {
  const estimate = estimates(p, tracker);
  const living = p.game.healers.filter(({ dying }) => !dying);
  const offs = checksOffFor(p.game, goal, [
    ...living.map((healer) => deathAfterEstimate(estimate(healer), foods.get(healer.id) ?? 0, p.game.tick)),
    ...unseenDeathTicks(p, tracker),
  ]);
  return sum(offs);
}

// how many checks off its tick each of the goal's remaining reserves would spawn, by spawn order
function checksOffFor(game: GameView, goal: ReserveGoal, deaths: readonly number[]): number[] {
  const spawns = spawnTicks(game, deaths);
  const firstId = game.healersTotal - spawns.length + 1;
  return spawns.flatMap((at, i) => {
    const target = goal.spawnOn[firstId + i];
    return target === undefined ? [] : [Math.min(Math.abs(at - target) / SPAWN_INTERVAL_TICKS, NEVER_CHECKS)];
  });
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// how many ticks ahead to look when chasing a healer
const MOST_CHASE_TICKS = 30;

// how many ticks a player running 2 tiles a tick takes to get beside the tile
function run(from: Tile, to: Tile): number {
  return Math.ceil(Math.max(chebyshev(from, to) - 1, 0) / 2);
}

// Returns how many ticks until the player can be beside the healer as it walks where it's heading.
function ticksToReach(p: PlayerApi, healer: HealerView): number {
  const heading = healerHeading(p, healer);
  let at = healer.position;
  for (let tick = 0; tick < MOST_CHASE_TICKS; tick++) {
    if (run(p.me.position, at) <= tick) {
      return tick;
    }
    at = penanceStep(p, at, heading);
  }
  return Infinity;
}

// every way to give each healer up to the most planned foods
function foodSplits(healers: number): number[][] {
  if (healers === 0) {
    return [[]];
  }
  const rest = foodSplits(healers - 1);
  return Array.from({ length: MOST_PLANNED_FOODS + 1 }, (_, foods) => rest.map((split) => [foods, ...split])).flat();
}

/**
 * Returns the foods for the goal's healers that make the reserves spawn closest to its ticks, using the fewest foods if
 * tied. The plan only uses the called food the player holds. The walks and foods have to fit in `ticks`, plus the run
 * from the last healer to `endAt` if given. Use Infinity to ignore walking. A tracker makes this more precise than
 * health bars.
 *
 * @example
 * ```ts
 * // the 6s and 18s each take a food in wave 10's second call so the 48s and 60s spawn on time
 * const goal = { spawnOn: { 5: 70, 6: 80, 7: 100 }, code: { 1: 1, 2: 0, 3: 1, 4: 0 } };
 * const plan = planReserves(d, goal, 12, { tracker: poisonTracker() });
 * ```
 */
export function planReserves(
  p: PlayerApi,
  goal: ReserveGoal,
  ticks: number,
  { endAt, tracker }: { endAt?: Tile; tracker?: PoisonTracker | undefined } = {},
): ReservePlan {
  const estimate = estimates(p, tracker);
  const living = p.game.healers.filter(({ dying }) => !dying);
  const candidates = living.filter(({ id }) => goal.code[id] !== undefined);
  const others = [
    ...living
      .filter((healer) => !candidates.includes(healer))
      .map((healer) => deathAfterEstimate(estimate(healer), 0, p.game.tick)),
    ...unseenDeathTicks(p, tracker),
  ];
  // foods only land once the player reaches the healer, so count the poison hits on the way
  const deathsByFoods = candidates.map((healer) => {
    const reach = ticksToReach(p, healer);
    const chase = Number.isFinite(reach) ? reach : 0;
    return Array.from({ length: MOST_PLANNED_FOODS + 1 }, (_, foods) =>
      deathAfterEstimate(estimate(healer), foods, p.game.tick, foods > 0 ? chase : 0),
    );
  });
  // the heard poison, or none while the player hasn't heard a new call yet
  const heard = p.heard;
  const foodsLeft = heard === null ? 0 : Math.max(p.me.count(heard as ItemKind) - (goal.kept?.() ?? 0), 0);
  const walk = (healer: HealerView) => ticksToReach(p, healer);
  let best: ReservePlan & { readonly cost: number } = { foods: new Map(), checksOff: Infinity, cost: Infinity };
  for (const split of foodSplits(candidates.length)) {
    const fed = candidates.filter((_, i) => split[i]! > 0);
    const total = split.reduce((sum, foods) => sum + foods, 0);
    const back = endAt === undefined ? 0 : Math.max(0, ...fed.map(({ position }) => run(position, endAt)));
    const time = total + back + fed.reduce((sum, healer) => sum + walk(healer), 0);
    if (total > foodsLeft || time > ticks) {
      continue;
    }
    const foods = new Map(candidates.map((healer, i) => [healer.id, split[i]!]));
    const offs = checksOffFor(p.game, goal, [...others, ...split.map((foods, i) => deathsByFoods[i]![foods]!)]);
    const off = sum(offs);
    const strays = candidates.reduce((count, { id }, i) => {
      const beyond = Math.max(split[i]! - goal.code[id]!, 0);
      return count + (goal.standIn === undefined || id === goal.standIn ? beyond : beyond * 2);
    }, 0);
    // The total checks off matter most, then the last reserve's, then the number of foods, then foods beyond the code.
    // A late last reserve delays the wave's end, so e.g. a 54s and 60s are better than a 48s and 66s.
    const cost = off * 1000 + (offs.at(-1) ?? 0) * 100 + total * 10 + strays;
    if (cost < best.cost) {
      best = { foods, checksOff: off, cost };
    }
  }
  return best;
}

/**
 * Returns the time in seconds of the first spawn check at or after the time, with checks every `interval`.
 *
 * @category Healer spawns
 */
export function spawnCheckAfter(time: number, interval = 6.0): number {
  return Math.ceil(time / interval - 1e-6) * interval;
}

/**
 * Returns the reserves' spawn times in seconds, based on the deaths before them. Each reserve spawns on the first check
 * after a death, one per check, and never before its spawn time in the code.
 */
export function reserveSpawnTimes(deaths: readonly number[], codeSpawns: readonly number[], interval = 6.0): number[] {
  const spawns: number[] = [];
  [...deaths]
    .sort((a, b) => a - b)
    .forEach((death, i) => {
      const previous = spawns.at(-1) ?? -Infinity;
      spawns.push(Math.max(spawnCheckAfter(death, interval), previous + interval, codeSpawns[i] ?? -Infinity));
    });
  return spawns;
}
