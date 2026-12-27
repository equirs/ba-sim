import { ZONE_SIZE } from "../../ba-sim/mechanics";
import { chebyshev, type Tile } from "../tile";

/** The farthest an NPC can be from a player, in tiles, and still be in the player's view. */
export const VIEW_DISTANCE = 15;
// keeps a zone's x and y apart in one number, above any region's zone count
const ZONE_ROW = 1024;

interface Npc {
  readonly position: Tile;
}

interface ZoneEntry {
  readonly zone: number;
  /** A count of zone entries across all NPCs, which orders those of the same tick. */
  readonly entry: number;
  readonly tick: number;
}

/** Records when each NPC entered its 8x8 zone. */
export class ZoneEntries {
  private readonly zones = new WeakMap<Npc, ZoneEntry>();
  private entries = 0;

  /** Records the NPCs' entries after a tick's movement. */
  update(npcs: readonly Npc[], tick: number): void {
    for (const npc of npcs) {
      const zone = zoneOf(npc.position);
      if (this.zones.get(npc)?.zone !== zone) {
        this.zones.set(npc, { zone, entry: this.entries++, tick });
      }
    }
  }

  /** Returns the NPC's place in the order of all zone entries. */
  entryOf(npc: Npc): number {
    return this.zones.get(npc)?.entry ?? 0;
  }

  /** Returns the tick the NPC entered its zone. */
  tickOf(npc: Npc): number {
    return this.zones.get(npc)?.tick ?? 0;
  }
}

/**
 * Tracks the order a player's client learned of the NPCs in view, which is the order it lists them in. NPCs that come
 * into view on the same tick join in the order they entered their 8x8 zone.
 */
export class NpcView<T extends Npc> {
  private known: T[] = [];
  private readonly isKnown = new Set<T>();

  constructor(private readonly zones: ZoneEntries) {}

  /** The NPCs in view, earliest known first. */
  get order(): readonly T[] {
    return this.known;
  }

  /** Updates the view after a tick's movement, from the NPCs in the world and the viewer's tile. */
  update(npcs: readonly T[], viewer: Tile): void {
    const inView = npcs.filter((npc) => chebyshev(npc.position, viewer) <= VIEW_DISTANCE);
    if (inView.length === this.known.length && inView.every((npc) => this.isKnown.has(npc))) {
      return;
    }
    const staying = new Set(inView);
    this.known = this.known.filter((npc) => staying.has(npc));
    const arrivals = inView.filter((npc) => !this.isKnown.has(npc));
    this.known.push(...arrivals.sort((a, b) => this.zones.entryOf(a) - this.zones.entryOf(b)));
    this.isKnown.clear();
    this.known.forEach((npc) => this.isKnown.add(npc));
  }
}

function zoneOf({ x, y }: Tile): number {
  return Math.floor(x / ZONE_SIZE) + Math.floor(y / ZONE_SIZE) * ZONE_ROW;
}
