import { ITEM_NAMES, type ItemKind } from "../../sim/items/items";

const STORAGE_KEY = "ba-sim.inventory-tags";

/** The Inventory Tags plugin's tags: a "#rrggbb" color per item kind, kept in local storage like RuneLite's config. */
export class InventoryTags {
  private readonly colors: Map<ItemKind, string>;

  constructor(private readonly storage: Storage | null) {
    this.colors = parseTags(read(storage));
  }

  colorOf(item: ItemKind): string | null {
    return this.colors.get(item) ?? null;
  }

  set(item: ItemKind, color: string): void {
    this.colors.set(item, color.toLowerCase());
    this.save();
  }

  unset(item: ItemKind): void {
    this.colors.delete(item);
    this.save();
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.colors)));
    } catch {
      // storage can be full or blocked; tags still work for this visit
    }
  }
}

function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

// tags saved for item kinds the sim no longer has are dropped
function parseTags(json: string | null): Map<ItemKind, string> {
  const tags = new Map<ItemKind, string>();
  if (json === null) {
    return tags;
  }
  try {
    for (const [item, color] of Object.entries(JSON.parse(json) as Record<string, unknown>)) {
      if (item in ITEM_NAMES && typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) {
        tags.set(item as ItemKind, color.toLowerCase());
      }
    }
  } catch {
    // a corrupt entry starts with no tags
  }
  return tags;
}
