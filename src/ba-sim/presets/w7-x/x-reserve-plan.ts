import type { HealerApi, HealerView } from "../../core/api";
import { TICK, waveTick } from "../../core/time";
import type { CodeStep } from "../../utils/healer/code-steps";
import { deathFromFoods } from "../../utils/penance/poison";
import { reserveSpawnTimes, spawnCheckAfter } from "../../utils/penance/reserves";
import { SPAWN_INTERVAL_SECONDS } from "../../mechanics";
/** When the reserves spawn if the code goes to plan. */
export const X_SEVEN_CODE_SPAWNS = [42.0, 48.0, 54.0];
/** Latest the last reserve can spawn if a first call healer dies late. */
export const X_SEVEN_LATEST_SPAWN = 60.0;

/** Which ticks your foods landed on, by healer (spawn order). */
export type FoodTicks = ReadonlyMap<number, readonly number[]>;

/** When reserves will spawn, and which first call healers need more food to keep the last one from being late. */
export interface XSevenReservePlan {
  readonly spawns: number[];
  readonly rescues: CodeStep[];
}

const CALL_CHANGE = 30.0;
const [SIX, TWELVE, EIGHTEEN, TWENTY_FOUR] = [1, 2, 3, 4];
// 18s's first food must land by now
const EIGHTEEN_FED_BY = 20.4;
// a late 18s with 6 foods dies after 48.0, so it needs 7
const LATE_EIGHTEEN_FOODS = 7;
const RESCUE_BY = 48.0;

/**
 * Works out when the 6s, 12s and 18s die from your own foods. Only one reserve can spawn per check, so they need to die
 * by 48.0, 54.0 and 60.0 for the last one to be out by 60.0.
 * If one won't make it, give it the fewest foods that fix it. If nothing fixes it, save the food for others. A late 18s
 * gets up to 7 before 48.0 if you need it for the 48s.
 * Ignores the 24s, since it gets its second food later. Healers you can't see count as last seen.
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
      const by = X_SEVEN_LATEST_SPAWN - SPAWN_INTERVAL_SECONDS * (X_SEVEN_CODE_SPAWNS.length - 1 - dead - i);
      const late = lateEighteen && healer.id === EIGHTEEN && i === 1 - dead && healer.foodsEaten < LATE_EIGHTEEN_FOODS;
      const foods = late
        ? LATE_EIGHTEEN_FOODS - healer.foodsEaten
        : spawnCheckAfter(deaths.get(healer)!) > by + TICK / 2
          ? rescueFoods(healer, fedOn(healer.id), by)
          : null;
      if (foods !== null) {
        rescues.push({ healer: healer.id, foods, from: CALL_CHANGE, until: RESCUE_BY, direct: true });
        deaths.set(healer, late ? by - SPAWN_INTERVAL_SECONDS : by);
      }
    });
  const spawns = reserveSpawnTimes([...Array<number>(dead).fill(0), ...deaths.values()], X_SEVEN_CODE_SPAWNS);
  return { spawns, rescues };
}

// second call foods land from here, after the restock
const RESTOCKED_BY = 39.0;
const MOST_RESCUE_FOODS = 6;

// fewest second call foods after the restock that kill it by this time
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
 * Returns the earliest the last reserve can spawn (in seconds), going by foods landed and foods still owed. `codeFoods`
 * is how many a healer gets in total.
 * Each reserve needs one of the 6s, 12s, 18s or 24s dead.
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
