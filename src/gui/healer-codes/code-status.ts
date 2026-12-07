import type { Game } from "../../sim/game";
import type { HealerFood } from "../../sim/penance/healers/healers";
import type { CodeEntry, CodePart } from "./code-text";

/** How a piece of a code stands: not yet due, still owed, done, or missed. */
export type CodeStatus = "none" | "pending" | "done" | "missed";

/** What a code's status reads from the wave. */
export interface CodeState {
  /** The current call's index. */
  readonly call: number;
  /** The tick each call started on. */
  readonly callStarts: readonly number[];
  readonly tick: number;
  /** How many healers have spawned. */
  readonly spawned: number;
  /** The tick each healer died on in spawn order, or null. */
  readonly deaths: readonly (number | null)[];
  /** The tick each living healer's poison kills it on with no more food, in spawn order, or null. */
  readonly poisonDeaths: readonly (number | null)[];
  /** Whether each living healer's first food landed, or will land, after its spawn's poison timer, in spawn order. */
  readonly poisonedLate: readonly boolean[];
  readonly foods: readonly HealerFood[];
}

/** Where an entry's foods fall in its call: the call's index, and the foods its earlier and later lines take. */
export interface Slot {
  readonly call: number;
  readonly earlier: number;
  readonly later: number;
  /** Whether it's the code's last call. */
  readonly last: boolean;
}

const TICK = 0.6;
const POISON_INTERVAL = 5;
// the tick after 12.0, or after 12.6 for an overstock of 2 takes or more
const SIX_SECOND_DUE = Math.round(12.0 / TICK) + 1;
const OVERSTOCK_SIX_DUE = SIX_SECOND_DUE + 1;
const OVERSTOCK_TAKES = 2;

/** Returns the wave's state for a code that takes the first call `takes` times before the Stock-Up. */
export function codeState(game: Game, takes = 0): CodeState {
  return {
    call: game.callStarts.length - 1,
    callStarts: game.callStarts,
    tick: game.ticks,
    spawned: game.healers.out,
    deaths: game.healers.deathTicks(),
    poisonDeaths: Array.from(
      { length: game.healers.counts.total },
      (_, i) => game.healers.living(i + 1)?.naturalDeathTick(game.ticks) ?? null,
    ),
    poisonedLate: Array.from({ length: game.healers.counts.total }, (_, i) => poisonedLate(game, i + 1, takes)),
    foods: game.healers.foods,
  };
}

// A first food within 5 ticks of the spawn keeps the spawn's poison timer. A later one starts it over, which costs ticks.
// The 6s is fed while the healer stocks, so it's late only after 12.0, or after 12.6 with 2 takes or more (user).
function poisonedLate(game: Game, id: number, takes: number): boolean {
  const healer = game.healers.living(id);
  if (healer === undefined) {
    return false;
  }
  const sixDue = takes >= OVERSTOCK_TAKES ? OVERSTOCK_SIX_DUE : SIX_SECOND_DUE;
  const due = id === 1 ? sixDue : healer.spawnedOn + POISON_INTERVAL;
  const first = game.healers.foods.find((food) => food.healer === id);
  return (first?.tick ?? game.ticks) >= due;
}

/** Returns the status of a piece of a healer's text. */
export function partStatus(part: CodePart, slot: Slot, state: CodeState): CodeStatus {
  if (slot.call > state.call) {
    return "none";
  }
  const foods = foodsStatus(part.entry, slot, state);
  if (part.piece === "foods" || part.piece === "or") {
    return foods;
  }
  return part.piece === "after"
    ? afterStatus(part.entry, slot, state, foods)
    : byStatus(part.entry, slot, state, foods);
}

/**
 * Returns an alternative's status: missed if any piece is, else owed if any piece is. One needing no food fits while
 * the healer has no food but what later lines of the call take.
 */
export function entryStatus(entry: CodeEntry, slot: Slot, state: CodeState): CodeStatus {
  if (slot.call > state.call) {
    return "none";
  }
  if (entry.need === 0) {
    return eatenIn(entry.healer, slot, state).length - slot.earlier > slot.later ? "missed" : "none";
  }
  const foods = foodsStatus(entry, slot, state);
  const pieces = [foods, afterStatus(entry, slot, state, foods), byStatus(entry, slot, state, foods)];
  return (["missed", "pending", "done"] as const).find((status) => pieces.includes(status)) ?? "none";
}

// A healer that died needs no more food on the last call or to spam. Before the last call, its death has to come from
// the code, since it brings out a reserve on time (user), so one that died short misses, unless it died before the call.
// One not out yet in the current call isn't owed food yet.
function foodsStatus({ healer, need }: CodeEntry, slot: Slot, state: CodeState): CodeStatus {
  const diedOn = state.deaths[healer - 1] ?? null;
  const eaten = eatenIn(healer, slot, state).length - slot.earlier;
  if (need === 0) {
    return "none";
  }
  if (need !== "spam" && eaten >= need) {
    return "done";
  }
  if (diedOn !== null) {
    if (slot.last || need === "spam") {
      return "done";
    }
    return diedOn < (state.callStarts[slot.call] ?? 0) ? "none" : "missed";
  }
  if (slot.call < state.call) {
    return "missed";
  }
  return healer > state.spawned ? "none" : "pending";
}

// whether the last food the code counts landed at or after the time
function afterStatus({ healer, need, after }: CodeEntry, slot: Slot, state: CodeState, foods: CodeStatus): CodeStatus {
  const last = typeof need === "number" ? eatenIn(healer, slot, state)[slot.earlier + need - 1] : undefined;
  if (after === null || last === undefined) {
    return foods === "done" ? "none" : foods;
  }
  return last.tick >= tickAtOrAfter(after) ? "done" : "missed";
}

// Whether the line's first food, the rp, landed strictly before the time, which is missed once the time comes without
// it. A late rp makes the healer need more food.
function byStatus({ healer, by }: CodeEntry, slot: Slot, state: CodeState, foods: CodeStatus): CodeStatus {
  const rp = eatenIn(healer, slot, state)[slot.earlier];
  if (by === null) {
    return "none";
  }
  const byTick = tickAtOrAfter(by);
  if (rp !== undefined) {
    return rp.tick < byTick ? "done" : "missed";
  }
  if (foods === "done") {
    return "none";
  }
  return foods === "pending" && state.tick >= byTick ? "missed" : foods;
}

/** Returns the first tick at or after the time, e.g. 24 (14.4) for "(14)". */
export function tickAtOrAfter(seconds: number): number {
  // a tolerance for float error, e.g. 15 / 0.6
  return Math.ceil(seconds / TICK - 1e-9);
}

function eatenIn(healer: number, { call }: Slot, state: CodeState): HealerFood[] {
  return state.foods.filter((food) => food.healer === healer && food.call === call);
}
