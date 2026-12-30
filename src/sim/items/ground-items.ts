import { isFood, isPoisonFood, type ItemKind } from "./items";
import type { Player } from "../player/player";
import { sameTile, type Tile } from "../tile";
import { ZONE_SIZE } from "../../ba-sim/mechanics";

// how long a tradeable item shows only to the player who dropped it
const PRIVATE_TICKS = 100;

export interface GroundItem {
  readonly kind: ItemKind;
  readonly tile: Tile;
  /** Whether food matched the dropper's call when it was dropped. Always false for other items. */
  readonly good: boolean;
  /** The player who dropped it and the tick they did, which hides it from the others (see {@link seesItem}). */
  readonly dropped?: { readonly by: Player; readonly on: number };
}

/**
 * Returns whether the player sees the item on the tick: anything not dropped, their own drops, and others' after 100
 * ticks (60s). Dropped food never shows to others.
 */
export function seesItem(viewer: Player, tick: number, { kind, dropped }: GroundItem): boolean {
  if (dropped === undefined || dropped.by === viewer) {
    return true;
  }
  return !isFood(kind) && !isPoisonFood(kind) && tick >= dropped.on + PRIVATE_TICKS;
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

  /** Adds the item on each tile that lacks one, e.g. the logs on their spawns. */
  restock(kind: ItemKind, tiles: readonly Tile[]): void {
    for (const tile of tiles) {
      if (!this.at(tile).some((item) => item.kind === kind)) {
        this.add({ kind, tile, good: false });
      }
    }
  }

  all(): GroundItem[] {
    return [...this.zones.values()].flat();
  }

  /** Returns the items the player sees on the tick. Runners see every item, as the server does. */
  seenBy(viewer: Player, tick: number): GroundItem[] {
    return this.all().filter((item) => seesItem(viewer, tick, item));
  }

  /** Returns the items on a tile that the player sees on the tick, newest first. */
  seenAt(t: Tile, viewer: Player, tick: number): GroundItem[] {
    return this.at(t).filter((item) => seesItem(viewer, tick, item));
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

  /**
   * Removes the oldest item of the given kind on the tile, and returns it. A player's "Take" works this way, so
   * picking one food off a stack leaves the newest, which runners target. A taker only finds items they see.
   */
  takeOldest(t: Tile, kind: ItemKind, taker?: { readonly player: Player; readonly tick: number }): GroundItem | null {
    const zone = this.zones.get(zoneKey(t)) ?? [];
    const seen = (item: GroundItem) => taker === undefined || seesItem(taker.player, taker.tick, item);
    const index = zone.findIndex((item) => item.kind === kind && sameTile(item.tile, t) && seen(item));
    return index === -1 ? null : zone.splice(index, 1)[0]!;
  }
}

function zoneKey(t: Tile): string {
  return `${Math.floor(t.x / ZONE_SIZE)},${Math.floor(t.y / ZONE_SIZE)}`;
}
