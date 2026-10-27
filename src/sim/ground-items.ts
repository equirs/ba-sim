import type { ItemKind } from "./items";
import { sameTile, type Tile } from "./tile";

export const ZONE_SIZE = 8;

export interface GroundItem {
  readonly kind: ItemKind;
  readonly tile: Tile;
  /** Whether food matched the call when it was dropped. Always false for other items. */
  readonly good: boolean;
}

/** Items on the floor, kept per 8x8 zone in the order they appeared, as runners search them. */
export class GroundItems {
  private readonly zones = new Map<string, GroundItem[]>();

  add(item: GroundItem): void {
    const key = zoneKey(item.tile);
    const zone = this.zones.get(key);
    if (zone === undefined) {
      this.zones.set(key, [item]);
    } else {
      zone.push(item);
    }
  }

  /** Returns the items on a tile, newest first. */
  at(t: Tile): GroundItem[] {
    return this.inZoneOf(t).filter((item) => sameTile(item.tile, t));
  }

  /** Returns the items in the zone holding the tile, newest first. */
  inZoneOf(t: Tile): GroundItem[] {
    return [...(this.zones.get(zoneKey(t)) ?? [])].reverse();
  }

  all(): GroundItem[] {
    return [...this.zones.values()].flat();
  }

  contains(item: GroundItem): boolean {
    return this.zones.get(zoneKey(item.tile))?.includes(item) ?? false;
  }

  remove(item: GroundItem): void {
    const zone = this.zones.get(zoneKey(item.tile)) ?? [];
    const index = zone.indexOf(item);
    if (index !== -1) {
      zone.splice(index, 1);
    }
  }

  /** Removes the newest item of the given kind on the tile, and returns it. */
  takeNewest(t: Tile, kind: ItemKind): GroundItem | null {
    const zone = this.zones.get(zoneKey(t)) ?? [];
    for (let i = zone.length - 1; i >= 0; i--) {
      const item = zone[i]!;
      if (item.kind === kind && sameTile(item.tile, t)) {
        zone.splice(i, 1);
        return item;
      }
    }
    return null;
  }
}

function zoneKey(t: Tile): string {
  return `${Math.floor(t.x / ZONE_SIZE)},${Math.floor(t.y / ZONE_SIZE)}`;
}
