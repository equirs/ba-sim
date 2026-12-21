import type { HealerApi, HealerView } from "../../core/api";
import { TICK, waveTick } from "../../core/time";
import type { CodeStep } from "../healer/healer-codes";
import { deathFromFoods } from "../penance/poison";
import { reserveSpawnTimes, spawnCheckAfter } from "../penance/reserves";

const CALL_CHANGE = 30.0;
// spawn checks come every 6 seconds, and the code's reserves are out by 54.0 (user)
const SPAWN_CHECKS = 6.0;
/** The W7 X code's reserve spawns. */
export const X_SEVEN_CODE_SPAWNS = [42.0, 48.0, 54.0];
/** The latest spawn a slow first call healer may hold the last reserve to (user). */
export const X_SEVEN_LATEST_SPAWN = 60.0;
const SIX = 1;
const TWELVE = 2;
const EIGHTEEN = 3;
const TWENTY_FOUR = 4;
// the 18s's first food is due by then (user)
const EIGHTEEN_FED_BY = 20.4;
// a late 18s dies after 48.0 on 6 foods, so 7 make its spawn (user)
const LATE_EIGHTEEN_FOODS = 7;
// when the second call's foods start landing, after the restock
const RESTOCKED_BY = 39.0;
const RESCUE_BY = 48.0;
const MOST_RESCUE_FOODS = 6;

/** The ticks the player's foods landed on, by the healer's spawn order. */
export type FoodTicks = ReadonlyMap<number, readonly number[]>;

/** The reserves' spawn times, and the foods for first call healers that would hold the last spawn past 54.0. */
export interface XSevenReservePlan {
  readonly spawns: number[];
  readonly rescues: CodeStep[];
}

// the fewest second-call foods, landing from the restock on, that make poison kill the healer by the time
function rescueFoods(healer: HealerView, fed: readonly number[], time: number): number | null {
  const from = waveTick(RESTOCKED_BY);
  for (let foods = 1; foods <= MOST_RESCUE_FOODS; foods++) {
    const fedOn = Array.from({ length: foods }, (_, i) => from + i);
    if (deathFromFoods(healer, [...fed, ...fedOn]) * TICK <= time + TICK / 2) {
      return foods;
    }
  }
  return null;
}

/**
 * Plans the W7 X reserves from the deaths of the 6s, 12s and 18s, which the player knows from their own food ticks. With
 * one reserve a check, the deaths in order have to come by 48.0, 54.0 and 60.0 for the last reserve to be out by 60.0. A
 * healer that misses its time gets the fewest foods that make it, and the rest no more food, which is better saved for
 * healers that need it (user). A late 18s that the code needs for the 48s gets foods up to 7 before 48.0 (user). The 24s
 * gets its second food later, so it isn't counted. Healers out of view, e.g. a 12s across the map, count as last seen.
 */
export function planXSevenReserves(h: HealerApi, fed: FoodTicks): XSevenReservePlan {
  const living = [SIX, TWELVE, EIGHTEEN]
    .map((id) => h.game.healer(id) ?? h.game.lastSeenHealer(id)?.healer)
    .filter((healer) => healer !== undefined && !healer.dying) as HealerView[];
  const fedOn = (id: number) => fed.get(id) ?? [];
  const deaths = new Map(living.map((healer) => [healer, deathFromFoods(healer, fedOn(healer.id)) * TICK]));
  const lateEighteen = (fedOn(EIGHTEEN)[0] ?? Infinity) * TICK > EIGHTEEN_FED_BY + TICK / 2;
  const dead = X_SEVEN_CODE_SPAWNS.length - living.length;
  const rescues: CodeStep[] = [];
  [...deaths.keys()]
    .sort((a, b) => deaths.get(a)! - deaths.get(b)!)
    .forEach((healer, i) => {
      const by = X_SEVEN_LATEST_SPAWN - SPAWN_CHECKS * (X_SEVEN_CODE_SPAWNS.length - 1 - dead - i);
      const late = lateEighteen && healer.id === EIGHTEEN && i === 1 - dead && healer.foodsEaten < LATE_EIGHTEEN_FOODS;
      const foods = late
        ? LATE_EIGHTEEN_FOODS - healer.foodsEaten
        : spawnCheckAfter(deaths.get(healer)!) > by + TICK / 2
          ? rescueFoods(healer, fedOn(healer.id), by)
          : null;
      if (foods !== null) {
        rescues.push({ healer: healer.id, foods, from: CALL_CHANGE, until: RESCUE_BY, direct: true });
        deaths.set(healer, late ? by - SPAWN_CHECKS : by);
      }
    });
  const spawns = reserveSpawnTimes([...Array<number>(dead).fill(0), ...deaths.values()], X_SEVEN_CODE_SPAWNS);
  return { spawns, rescues };
}

/**
 * Returns the earliest the last W7 X reserve can spawn, in seconds, from the player's own foods on the first call healers
 * and those still owed, landing from now on. `codeFoods` gives the foods a healer gets in all. Each reserve needs one of
 * the 6s, 12s, 18s and 24s dead.
 */
export function xSevenLastSpawn(h: HealerApi, fed: FoodTicks, codeFoods: (id: number) => number): number {
  const from = Math.max(h.game.tick + 1, waveTick(RESTOCKED_BY));
  const deaths = [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR].flatMap((id) => {
    const healer = h.game.healer(id) ?? h.game.lastSeenHealer(id)?.healer;
    if (healer === undefined) {
      return [];
    }
    const eaten = fed.get(id) ?? [];
    const due = healer.dying ? 0 : Math.max(0, codeFoods(id) - eaten.length);
    const owed = Array.from({ length: due }, (_, i) => from + i);
    return [deathFromFoods(healer, [...eaten, ...owed]) * TICK];
  });
  const earliest = deaths.sort((a, b) => a - b).slice(0, X_SEVEN_CODE_SPAWNS.length);
  return reserveSpawnTimes(earliest, X_SEVEN_CODE_SPAWNS).at(-1) ?? 0;
}
