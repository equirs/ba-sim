import type { Hit } from "../../penance/hits";
import { sameTile, type Tile } from "../../tile";

/** How many ticks a health bar shows after a hitsplat (300 client cycles). */
export const BAR_TICKS = 10;

interface BarNpc {
  readonly position: Tile;
  readonly previousPosition: Tile;
  readonly hits: readonly Hit[];
}

/** Returns whether the NPC's health bar shows on the tick, which it does for 10 ticks after a hitsplat. */
export function barShows(npc: BarNpc, tick: number): boolean {
  const last = npc.hits.at(-1);
  return last !== undefined && tick - last.tick < BAR_TICKS;
}

function isStill(npc: BarNpc): boolean {
  return sameTile(npc.position, npc.previousPosition);
}

/**
 * Returns the NPCs whose health bars a player can read, from their client's list of them: every moving one with a bar,
 * and in a still stack the drawn one on top and the hidden one whose static bar draws over the other hidden ones' (user).
 */
export function readableBars<T extends BarNpc>(order: readonly T[], tick: number): Set<T> {
  const readable = new Set<T>();
  const stacks = new Map<string, T[]>();
  for (const npc of order) {
    if (isStill(npc)) {
      stackOf(stacks, npc).push(npc);
    } else if (barShows(npc, tick)) {
      readable.add(npc);
    }
  }
  for (const [drawn, ...hidden] of stacks.values()) {
    if (drawn !== undefined && barShows(drawn, tick)) {
      readable.add(drawn);
    }
    const onTop = hidden.filter((npc) => barShows(npc, tick)).at(-1);
    if (onTop !== undefined) {
      readable.add(onTop);
    }
  }
  return readable;
}

/** Returns the NPCs a player would see a health bar on if they were hit: every moving one, and each still stack's drawn one. */
export function exposed<T extends BarNpc>(order: readonly T[]): Set<T> {
  const drawn = new Set<string>();
  return new Set(
    order.filter((npc) => {
      if (!isStill(npc)) {
        return true;
      }
      const key = `${npc.position.x},${npc.position.y}`;
      const first = !drawn.has(key);
      drawn.add(key);
      return first;
    }),
  );
}

function stackOf<T extends BarNpc>(stacks: Map<string, T[]>, npc: T): T[] {
  const key = `${npc.position.x},${npc.position.y}`;
  const stack = stacks.get(key) ?? [];
  stacks.set(key, stack);
  return stack;
}
