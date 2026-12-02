import { entryStatus, partStatus, tickAtOrAfter, type CodeState, type CodeStatus, type Slot } from "./code-status";
import { entriesOf, type CodeCell, type CodeEntry, type CodeRow } from "./code-text";

// the order alternatives rank in, the best first
const RANK: readonly CodeStatus[] = ["done", "none", "pending", "missed"];

/**
 * Returns the status of each piece of the code, by row and cell. A healer's cell with alternatives shows one status
 * throughout: the alternative it took in its first such cell, e.g. "1" of "1/0", sets the one it takes later, e.g. "0"
 * of "0/1". Until then, the best alternative's. A line continuing a call counts the foods after the ones the lines above
 * took. On the last call, a healer whose poison kills it by the end, in seconds, shows as done, since extra food and
 * eggs often make up for a missed code.
 */
export function codeStatuses(rows: readonly CodeRow[], state: CodeState, end: number | null = null): CodeStatus[][][] {
  const lastCall = Math.max(...rows.map((row) => (row.kind === "call" ? row.call : -1)));
  const diesInTime = (healer: number) => {
    const tick = state.poisonDeaths[healer - 1];
    return end !== null && tick !== null && tick !== undefined && tick <= tickAtOrAfter(end);
  };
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
      const slot: Slot = { call, earlier: took.get(healer) ?? 0, later: laterFoods(rows, r, healer) };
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
      return entries.length === 1
        ? cell.map((part) => partStatus(part, slot, state))
        : cell.map(() => statuses[shown]!);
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
