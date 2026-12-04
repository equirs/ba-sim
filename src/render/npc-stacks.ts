import { sameTile, type Tile } from "../sim/tile";

interface StackedNpc {
  readonly position: Tile;
  readonly previousPosition: Tile;
}

function isStill(npc: StackedNpc): boolean {
  return sameTile(npc.position, npc.previousPosition);
}

/**
 * Returns the NPCs the client draws, from its list of them. Of the NPCs standing still on a tile, it only draws the first
 * in the list, so a healer spawning on a still healer starts out hidden. It draws every moving NPC.
 */
export function drawnNpcs<T extends StackedNpc>(order: readonly T[]): T[] {
  const taken = new Set<string>();
  return order.filter((npc) => {
    if (!isStill(npc)) {
      return true;
    }
    const key = `${npc.position.x},${npc.position.y}`;
    const first = !taken.has(key);
    taken.add(key);
    return first;
  });
}

/**
 * Returns the menu lines for a drawn NPC, top first. Standing still, it lists itself, then the NPCs hidden under it from
 * the last in the list (e.g. 1, 4, 3, 2).
 */
export function npcStack<T extends StackedNpc>(order: readonly T[], npc: T): T[] {
  if (!isStill(npc)) {
    return [npc];
  }
  const under = order.filter((other) => other !== npc && isStill(other) && sameTile(other.position, npc.position));
  return [npc, ...under.reverse()];
}

/** Returns the NPCs as a menu over all of them lists them, top first: the last drawn first, each with its stack. */
export function npcMenuOrder<T extends StackedNpc>(order: readonly T[]): T[] {
  return drawnNpcs(order)
    .reverse()
    .flatMap((npc) => npcStack(order, npc));
}
