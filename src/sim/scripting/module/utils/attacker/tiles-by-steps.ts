import type { AttackerApi, Tile } from "../../core/api";
import { tile } from "../../core/tile";

/** Yields the walkable tiles around the tile, nearest first by the steps a walk takes, up to the most steps. */
export function* tilesBySteps(a: AttackerApi, from: Tile, most: number): Generator<{ at: Tile; steps: number }> {
  const key = (t: Tile) => `${t.x},${t.y}`;
  const seen = new Set([key(from)]);
  let edge = [from];
  for (let steps = 1; steps <= most; steps++) {
    edge = edge.flatMap((t) => stepsFrom(a, t)).filter((t) => !seen.has(key(t)) && seen.add(key(t)));
    for (const at of edge) {
      yield { at, steps };
    }
  }
}

// the walkable tiles a step reaches, diagonals only past 2 walkable sides
function stepsFrom(a: AttackerApi, { x, y }: Tile): Tile[] {
  const walkable = (t: Tile) => a.game.isWalkable(t);
  const steps: Tile[] = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      const to = tile(x + dx, y + dy);
      const sides = dx === 0 || dy === 0 || (walkable(tile(x + dx, y)) && walkable(tile(x, y + dy)));
      if ((dx !== 0 || dy !== 0) && sides && walkable(to)) {
        steps.push(to);
      }
    }
  }
  return steps;
}
