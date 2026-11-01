/** Returns where a `tile(x, y)` covers the column (from 0) in the line, with its tile, or null if none does. */
export function tileAt(line: string, column: number): { x: number; y: number } | null {
  for (const match of line.matchAll(/\btile\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
    if (column >= match.index && column < match.index + match[0].length) {
      return { x: Number(match[1]), y: Number(match[2]) };
    }
  }
  return null;
}
