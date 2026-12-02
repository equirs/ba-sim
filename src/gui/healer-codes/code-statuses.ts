import { entryStatus, partStatus, tickAtOrAfter, type CodeState, type CodeStatus, type Slot } from "./code-status";
import { entriesOf, type CodeCell, type CodeEntry, type CodeRow } from "./code-text";

/** What a code aims for: the wave end in seconds, and the healers by spawn order it poisons late on purpose. */
export interface CodeAims {
  readonly end: number | null;
  readonly latePoison: readonly number[];
}

const NO_AIMS: CodeAims = { end: null, latePoison: [] };

// the order alternatives rank in, the best first
const RANK: readonly CodeStatus[] = ["done", "none", "pending", "missed"];

/**
 * Returns the status of each piece of the code, by row and cell. A healer's cell with alternatives shows one status
 * throughout: the alternative it took in its first such cell, e.g. "1" of "1/0", sets the one it takes later, e.g. "0"
 * of "0/1". Until then, the best alternative's. A line continuing a call counts the foods after the ones the lines above
 * took. A healer poisoned late shows as missed on the first call, unless the code poisons it late. On the last call, a
 * healer whose poison kills it by the end shows as done, since extra food and eggs often make up for a missed code.
 */
export function codeStatuses(rows: readonly CodeRow[], state: CodeState, aims: CodeAims = NO_AIMS): CodeStatus[][][] {
  const lastCall = Math.max(...rows.map((row) => (row.kind === "call" ? row.call : -1)));
  const diesInTime = (healer: number) => {
    const tick = state.poisonDeaths[healer - 1];
    return aims.end !== null && tick !== null && tick !== undefined && tick <= tickAtOrAfter(aims.end);
  };
  const late = (healer: number) => state.poisonedLate[healer - 1] === true && !aims.latePoison.includes(healer);
  // the alternative each healer took, by position
  const taken = new Map<number, number>();
  // the foods the current call's lines so far took, by healer
  let took = new Map<number, number>();
  let call = -1;
  return rows.map((row, r) => {
    if (row.kind === "text") {
      return [];
    }
    if (row.call !== call) {
      call = row.call;
      took = new Map();
    }
    return row.cells.map((cell) => {
      const entries = entriesOf(cell);
      const healer = entries[0]!.healer;
      const slot: Slot = {
        call,
        earlier: took.get(healer) ?? 0,
        later: laterFoods(rows, r, healer),
        last: call === lastCall,
      };
      const statuses = entries.map((entry) => entryStatus(entry, slot, state));
      if (entries.length > 1 && !taken.has(healer)) {
        const index = takenAlternative(statuses, call < state.call);
        if (index !== -1) {
          taken.set(healer, index);
        }
      }
      const shown = entries.length === 1 ? 0 : shownAlternative(statuses, taken.get(healer));
      took.set(healer, slot.earlier + foodsOf(entries[shown]!));
      if (call === lastCall && call <= state.call && diesInTime(healer)) {
        return cell.map((): CodeStatus => "done");
      }
      const shownStatuses =
        entries.length === 1 ? cell.map((part) => partStatus(part, slot, state)) : cell.map(() => statuses[shown]!);
      return call === 0 && late(healer)
        ? shownStatuses.map((status) => (status === "none" ? status : "missed"))
        : shownStatuses;
    });
  });
}

// the alternative that's done, or once the call is over, the one that fit with no food; -1 while undecided
function takenAlternative(statuses: readonly CodeStatus[], over: boolean): number {
  const done = statuses.indexOf("done");
  return done !== -1 || !over ? done : statuses.indexOf("none");
}

// the taken alternative, if the cell has one in its place, else the best
function shownAlternative(statuses: readonly CodeStatus[], taken: number | undefined): number {
  if (taken !== undefined && taken < statuses.length) {
    return taken;
  }
  const best = RANK.find((rank) => statuses.includes(rank))!;
  return statuses.indexOf(best);
}

// the fewest foods the healer's cells on the call's later lines take
function laterFoods(rows: readonly CodeRow[], from: number, healer: number): number {
  const call = rows[from]?.kind === "call" ? rows[from].call : -1;
  let foods = 0;
  for (const row of rows.slice(from + 1)) {
    if (row.kind === "text") {
      continue;
    }
    if (row.call !== call) {
      break;
    }
    const cell: CodeCell | undefined = row.cells[healer - 1];
    foods += cell === undefined ? 0 : Math.min(...entriesOf(cell).map(foodsOf));
  }
  return foods;
}

function foodsOf({ need }: CodeEntry): number {
  return need === "spam" ? 0 : need;
}
