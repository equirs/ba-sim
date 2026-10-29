import { ZONE_SIZE } from "./ground-items";
import { chebyshev, type Tile } from "./tile";

/** The farthest an NPC can be from a player, in tiles, and still be in the player's view. */
export const VIEW_DISTANCE = 15;

interface Npc {
  readonly position: Tile;
}

/**
 * Tracks the order a player's client learned of the NPCs in view, which is the order it draws them in. A stack of NPCs
 * on one tile shows the last one drawn on top. NPCs that come into view on the same tick join in the order they
 * entered their 8x8 zone.
 */
export class NpcView<T extends Npc> {
  private known: T[] = [];
  // each NPC's zone, and a count of zone entries across all NPCs when it entered
  private readonly zones = new Map<T, { readonly key: string; readonly entry: number }>();
  private entries = 0;

  /** The NPCs in view, earliest known first. */
  get order(): readonly T[] {
    return this.known;
  }

  /** Updates the view after a tick's movement, from the NPCs in the world and the viewer's tile. */
  update(npcs: readonly T[], viewer: Tile): void {
    const present = new Set(npcs);
    [...this.zones.keys()].filter((npc) => !present.has(npc)).forEach((npc) => this.zones.delete(npc));
    for (const npc of npcs) {
      const key = zoneKey(npc.position);
      if (this.zones.get(npc)?.key !== key) {
        this.zones.set(npc, { key, entry: this.entries++ });
      }
    }
    const inView = npcs.filter((npc) => chebyshev(npc.position, viewer) <= VIEW_DISTANCE);
    this.known = this.known.filter((npc) => inView.includes(npc));
    const arrivals = inView.filter((npc) => !this.known.includes(npc));
    this.known.push(...arrivals.sort((a, b) => this.zones.get(a)!.entry - this.zones.get(b)!.entry));
  }
}

function zoneKey({ x, y }: Tile): string {
  return `${Math.floor(x / ZONE_SIZE)},${Math.floor(y / ZONE_SIZE)}`;
}
