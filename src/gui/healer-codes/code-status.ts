import type { Game } from "../../sim/game";
import type { HealerFood } from "../../sim/healers/healers";
import type { CodeEntry, CodePart } from "./code-text";

/** How a piece of a code stands: not yet due, still owed, done, or missed. */
export type CodeStatus = "none" | "pending" | "done" | "missed";

/** What a code's status reads from the wave. */
export interface CodeState {
  /** The current call's index. */
  readonly call: number;
  readonly tick: number;
  /** How many healers have spawned. */
  readonly spawned: number;
  /** The tick each healer died on in spawn order, or null. */
  readonly deaths: readonly (number | null)[];
  /** The tick each living healer's poison kills it on with no more food, in spawn order, or null. */
  readonly poisonDeaths: readonly (number | null)[];
  readonly foods: readonly HealerFood[];
}

/** Where an entry's foods fall in its call: the call's index, and the foods its earlier and later lines take. */
export interface Slot {
  readonly call: number;
  readonly earlier: number;
  readonly later: number;
}

const TICK = 0.6;

export function codeState(game: Game): CodeState {
  return {
    call: game.callStarts.length - 1,
    tick: game.ticks,
    spawned: game.healers.out,
    deaths: game.healers.deathTicks(),
    poisonDeaths: Array.from(
      { length: game.healers.counts.total },
      (_, i) => game.healers.living(i + 1)?.naturalDeathTick(game.ticks) ?? null,
    ),
    foods: game.healers.foods,
  };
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

// A healer that died needs no more food. One not out yet in the current call isn't owed food yet.
function foodsStatus({ healer, need }: CodeEntry, slot: Slot, state: CodeState): CodeStatus {
  const dead = state.deaths[healer - 1] !== null && state.deaths[healer - 1] !== undefined;
  const eaten = eatenIn(healer, slot, state).length - slot.earlier;
  if (need === 0) {
    return "none";
  }
  if (dead || (need !== "spam" && eaten >= need)) {
    return "done";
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
