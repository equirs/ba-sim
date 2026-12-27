/** What pairing a sighting with an id costs when the player can rule it out, e.g. one seen too far to have walked. */
export const RULED_OUT = 1000;

/**
 * Returns the column picked for each row that makes the costs' sum lowest, each column at most once, or -1 for a row
 * left without one when there are more rows than columns.
 */
export function cheapestAssignment(costs: readonly (readonly number[])[]): number[] {
  const rows = costs.length;
  const columns = costs[0]?.length ?? 0;
  let best: { picks: number[]; total: number } = { picks: Array.from({ length: rows }, () => -1), total: Infinity };
  const picks: number[] = [];
  const taken = new Set<number>();
  const search = (row: number, total: number) => {
    if (total >= best.total) {
      return;
    }
    if (row === rows) {
      best = { picks: [...picks], total };
      return;
    }
    for (let column = 0; column < columns; column++) {
      if (!taken.has(column)) {
        taken.add(column);
        picks.push(column);
        search(row + 1, total + costs[row]![column]!);
        picks.pop();
        taken.delete(column);
      }
    }
    if (rows - row > columns - taken.size) {
      // a row left out costs more than any pairing
      picks.push(-1);
      search(row + 1, total + RULED_OUT * 2);
      picks.pop();
    }
  };
  search(0, 0);
  return best.picks;
}
