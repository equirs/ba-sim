import type { GameView, HealerView, ItemKind, PlayerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { penanceStep } from "../movement/moving";
import { deathTick, feedEstimate, poisonEstimate, poisonHit, type PoisonEstimate, type PoisonTracker } from "./poison";
import { typedTime } from "../wave-end/wave-end";

const MOST_FOODS = 8;
// poison.ts plays a healer forward this long
const MOST_TICKS = 100;

/** The ticks a healer should die in: after `after`, and by `by`. */
export interface DeathWindow {
  readonly after: number;
  readonly by: number;
}

// the healer's death after `foods` foods, one a tick from the tick after the delay, with the poison hits before them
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
 * It plays out the poison from the health bar.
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

const SPAWN_INTERVAL = 10;

/**
 * Returns the healer's death tick after `foods` foods, one a tick from the tick after `delay` ticks (e.g. a chase), or
 * Infinity if it lives on. It plays out the poison from the health bar.
 *
 * @category Poison and deaths
 */
export function deathAfter(healer: HealerView, foods: number, now: number, delay = 0): number {
  return deathAfterEstimate(poisonEstimate(healer), foods, now, delay);
}

/**
 * Returns the fewest foods, from 1, after which poison kills the healer by the goal tick, or `most` if none up to it do.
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
    if (deathAfter(healer, foods, now) <= goal) {
      return foods;
    }
  }
  return most;
}

/**
 * Returns the death tick like {@link deathAfter}, playing out the poison from an estimate, e.g. a tracker's.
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
 * Returns the ticks the healers yet to spawn come out on, in spawn order, if the living ones die on the ticks given
 * (Infinity for one that lives), out of view ones too. A spawn check brings out one healer while fewer than `cap` are
 * alive. It assumes the checks stay 10 ticks apart, so a stall throws it off. Infinity marks a healer that doesn't come
 * out within 100 ticks.
 *
 * @example
 * ```ts
 * const living = d.game.healers.filter(({ dying }) => !dying);
 * const deaths = [...living.map((healer) => deathAfter(healer, 0, d.game.tick)), ...unseenDeaths(d)];
 * const [next] = spawnTicks(d.game, deaths, 4);
 * ```
 *
 * @category Healer spawns
 */
export function spawnTicks(game: GameView, deaths: readonly number[], cap: number): number[] {
  const left = game.healersToSpawn;
  // every healer spawned on a check
  const phase = game.healers[0]?.spawnedOn ?? game.lastSeenHealer(1)?.healer.spawnedOn ?? 0;
  const untilCheck = (((phase - game.tick) % SPAWN_INTERVAL) + SPAWN_INTERVAL) % SPAWN_INTERVAL;
  const spawns: number[] = [];
  let check = game.tick + (untilCheck === 0 ? SPAWN_INTERVAL : untilCheck);
  for (; spawns.length < left && check <= game.tick + MOST_TICKS; check += SPAWN_INTERVAL) {
    const alive = deaths.length + spawns.length - deaths.filter((death) => death <= check).length;
    if (alive < cap) {
      spawns.push(check);
    }
  }
  return [...spawns, ...Array.from({ length: left - spawns.length }, () => Infinity)];
}

/**
 * Returns the death ticks, with no more food, of the healers alive out of view, played from their poison as last seen.
 * One never seen lives. With more last seen alive than are, the ones that die soonest count as dead.
 *
 * @example
 * ```ts
 * const outOfView = unseenDeaths(d).length;
 * ```
 *
 * @category Poison and deaths
 */
export function unseenDeaths(p: PlayerApi, tracker?: PoisonTracker): number[] {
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
 * Returns the tick the next healer spawns on if the living ones get no more food, those out of view as last seen, or
 * Infinity if none comes within 100 ticks. It assumes no stalls, like {@link spawnTicks}.
 *
 * @example
 * ```ts
 * // wave 9 has at most 6 healers out at once
 * const late = nextHealerSpawn(d, 6) > waveTick(54.0);
 * ```
 *
 * @category Healer spawns
 */
export function nextHealerSpawn(p: PlayerApi, cap: number, tracker?: PoisonTracker): number {
  const estimate = estimates(p, tracker);
  const living = p.game.healers.filter(({ dying }) => !dying);
  const deaths = living.map((healer) => deathAfterEstimate(estimate(healer), 0, p.game.tick));
  return spawnTicks(p.game, [...deaths, ...unseenDeaths(p, tracker)], cap)[0] ?? Infinity;
}

/**
 * Returns the estimates to play healers forward from: the tracker's, counted up to the tick, or the health bars'.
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
  // an update from the tick's checks comes after the steps read it
  tracker.update(p.game.tick, p.game.healers);
  return (healer) => tracker.estimate(healer);
}

/**
 * The reserve spawns a strat aims for, and the foods its code gives in the current call.
 *
 * @category Healer codes
 */
export interface ReserveGoal {
  /** The most healers out at once, e.g. 4 on wave 10. */
  readonly cap: number;
  /** The tick each healer yet to spawn should come out on, by spawn order (e.g. 70 for wave 10's 5th, the 42s). */
  readonly spawnOn: Readonly<Record<number, number>>;
  /** The healers the player may feed, with the foods the code gives each. Foods beyond those cost a little more. */
  readonly code: Readonly<Record<number, number>>;
  /** The healer that takes foods beyond the code before the others, e.g. W9's 18s for a 6s gone off. */
  readonly standIn?: number;
  /** The most checks late, in all, that are still worth feeding for. No limit by default. */
  readonly mostOff?: number;
  /** Returns how many of the called foods to keep for later, none by default. A plan needing them doesn't start. */
  readonly kept?: () => number;
}

/**
 * Returns the friends chat calls a healer player makes for reserves coming later than the goal's ticks, e.g. "54sp" for
 * a 48s at 54.0, which give the team a heads up.
 *
 * @example
 * ```ts
 * const goal = { cap: 4, spawnOn: { 5: 70, 6: 80 }, code: {} };
 * lateReserveCalls(goal, (id) => (id === 6 ? 90 : 70)).forEach((call) => d.chat(call));
 * ```
 */
export function lateReserveCalls(goal: ReserveGoal, spawnTick: (healerId: number) => number): string[] {
  return Object.entries(goal.spawnOn).flatMap(([id, onTime]) => {
    const spawn = spawnTick(Number(id));
    return Number.isFinite(spawn) && spawn > onTime ? [`${typedTime(spawn)}sp`] : [];
  });
}

/** Foods per healer id, with how many checks the reserves would spawn off the goal's ticks. */
export interface ReservePlan {
  readonly foods: ReadonlyMap<number, number>;
  readonly checksOff: number;
}

// a reserve that doesn't spawn within 100 ticks counts as this many checks off
const NEVER_CHECKS = 10;
const MOST_PLANNED_FOODS = 5;

/**
 * Returns how many checks the reserves would spawn off the goal's ticks, summed, if each living healer eats the foods
 * given, one a tick from the next tick. A tracker's counts beat the health bars.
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
    ...unseenDeaths(p, tracker),
  ]);
  return sum(offs);
}

// the checks each of the goal's reserves yet to spawn comes off its tick, by spawn order
function checksOffFor(game: GameView, goal: ReserveGoal, deaths: readonly number[]): number[] {
  const spawns = spawnTicks(game, deaths, goal.cap);
  const firstId = game.healersTotal - spawns.length + 1;
  return spawns.flatMap((at, i) => {
    const target = goal.spawnOn[firstId + i];
    return target === undefined ? [] : [Math.min(Math.abs(at - target) / SPAWN_INTERVAL, NEVER_CHECKS)];
  });
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// the most ticks a chase looks ahead
const MOST_CHASE_TICKS = 30;

// the ticks a player running 2 tiles a tick takes to get beside the tile
function run(from: Tile, to: Tile): number {
  return Math.ceil(Math.max(chebyshev(from, to) - 1, 0) / 2);
}

// Returns the first tick the player can be beside the healer as it walks to its destination.
function ticksToReach(p: PlayerApi, { position, destination }: HealerView): number {
  let at = position;
  for (let tick = 0; tick < MOST_CHASE_TICKS; tick++) {
    if (run(p.me.position, at) <= tick) {
      return tick;
    }
    at = penanceStep(p, at, destination);
  }
  return Infinity;
}

// every way to split up to the most planned foods each among the healers
function foodSplits(healers: number): number[][] {
  if (healers === 0) {
    return [[]];
  }
  const rest = foodSplits(healers - 1);
  return Array.from({ length: MOST_PLANNED_FOODS + 1 }, (_, foods) => rest.map((split) => [foods, ...split])).flat();
}

/**
 * Returns the foods on the goal's healers that bring the reserves out nearest its ticks, with the fewest foods among
 * ties. The plan fits the player's called food, and the walks and foods fit in `ticks` (Infinity to ignore reach), with
 * the run from the last healer to `endAt` if given. A tracker's counts beat the health bars.
 *
 * @example
 * ```ts
 * // the 6s and 18s each take a food in wave 10's second call so the 48s and 60s spawn on time
 * const goal = { cap: 4, spawnOn: { 5: 70, 6: 80, 7: 100 }, code: { 1: 1, 2: 0, 3: 1, 4: 0 } };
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
    ...unseenDeaths(p, tracker),
  ];
  // a food lands once the player reaches the healer, so the poison hits on the way still count
  const deathsByFoods = candidates.map((healer) => {
    const reach = ticksToReach(p, healer);
    const chase = Number.isFinite(reach) ? reach : 0;
    return Array.from({ length: MOST_PLANNED_FOODS + 1 }, (_, foods) =>
      deathAfterEstimate(estimate(healer), foods, p.game.tick, foods > 0 ? chase : 0),
    );
  });
  // the heard poison, which is none during the blank after a call change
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
    // Checks off matter most, then the last reserve's, then the foods, then foods beyond the code. A late last reserve
    // holds up the wave's end, so e.g. a 54s and 60s beat a 48s and 66s.
    const cost = off * 1000 + (offs.at(-1) ?? 0) * 100 + total * 10 + strays;
    if (cost < best.cost) {
      best = { foods, checksOff: off, cost };
    }
  }
  return best;
}

/**
 * Returns the spawn check on or after the time, in seconds, with checks every `interval`.
 *
 * @category Healer spawns
 */
export function spawnCheckAfter(time: number, interval = 6.0): number {
  return Math.ceil(time / interval - 1e-6) * interval;
}

/**
 * Returns the reserves' spawn times, in seconds, from the deaths before them. Each comes on the first spawn check after a
 * death, one a check, and none before the code's spawn for it.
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
