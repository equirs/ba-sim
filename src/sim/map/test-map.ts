import { CollisionMap } from "./collision-map";
import { OBJECT } from "./flags";

/**
 * Builds a map for tests from rows drawn north first, where "#" is an object and anything else is
 * floor. Extra flags are ORed onto tiles.
 */
export function mapFromRows(
  rows: readonly string[],
  extra: readonly { x: number; y: number; flags: number }[] = [],
): CollisionMap {
  const size = rows.length;
  const flags = new Array<number>(size * size).fill(0);
  rows.forEach((row, rowIndex) => {
    const y = size - 1 - rowIndex;
    [...row].forEach((char, x) => {
      if (char === "#") {
        flags[x + y * size] = OBJECT;
      }
    });
  });
  for (const { x, y, flags: bits } of extra) {
    flags[x + y * size]! |= bits;
  }
  return new CollisionMap(size, flags);
}
