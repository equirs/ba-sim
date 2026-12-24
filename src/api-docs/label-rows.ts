/** Returns the middles of label rows as close to the wanted ones as fit without overlap. Takes them from top to bottom. */
export function placeLabels(
  wanted: readonly number[],
  { height, rowHeight }: { readonly height: number; readonly rowHeight: number },
): number[] {
  const rows: number[] = [];
  for (const y of wanted) {
    rows.push(Math.max(y, (rows.at(-1) ?? -rowHeight / 2) + rowHeight));
  }
  let limit = height - rowHeight / 2;
  for (let i = rows.length - 1; i >= 0; i--) {
    rows[i] = Math.min(rows[i]!, limit);
    limit = rows[i]! - rowHeight;
  }
  return rows;
}
