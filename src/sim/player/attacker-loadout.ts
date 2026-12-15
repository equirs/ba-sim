import { clashingSlot, GEAR } from "../combat/gear";
import { INVENTORY_SIZE } from "./inventory";
import {
  ARMOUR,
  FORCING_ITEMS,
  isGear,
  isPotion,
  POTIONS,
  SKILLCAPES,
  STALL_ITEMS,
  STALL_SHIELDS,
  WEAPONS,
  type GearKind,
  type ItemKind,
} from "../items/items";
import type { GameOptions } from "../game-options";
import type { Player } from "./player";

/** An attacker's seat for loadouts: the main, who scrolls, or the second attacker. */
export type LoadoutSeat = "main" | "second";

/**
 * What an attacker starts the wave with: the gear worn and each inventory slot. Arrows come from the item machine
 * during the wave, so a loadout leaves free the slots they should fill.
 */
export interface AttackerLoadout {
  readonly worn: readonly GearKind[];
  readonly inventory: readonly (ItemKind | null)[];
}

/** Each seat's own loadout, where one is set. */
export type AttackerLoadouts = Partial<Record<LoadoutSeat, AttackerLoadout>>;

const HORN: ItemKind = "attacker-horn";
const SCROLL: ItemKind = "ba-scroll";

// the user's main kit: the ranged neck and the melee ring worn with the ranged void set
const DEFAULT_MAIN_WORN: readonly GearKind[] = [
  "void-ranger-helm",
  "infernal-max-cape",
  "necklace-of-rupture",
  "3rd-age-bow",
  "elite-void-top",
  "elite-void-robe",
  "void-knight-gloves",
  "avernic-treads-max",
  "ultor-ring",
];
// the user's saved main loadout (2026-11-20), slot by slot, with the achievement cape in its slot from their 11-19 log.
// Slots 8, 9, 12 and 13 stay free for the four arrows, as in their logs.
const DEFAULT_MAIN_INVENTORY: readonly (ItemKind | null)[] = [
  HORN,
  "amulet-of-rancour",
  "nuffs-certificate",
  "shrink-me-quick",
  "dragon-claws",
  "void-melee-helm",
  "book-of-egg",
  "scrawled-note",
  null,
  null,
  "locator-orb",
  "stone-tablet",
  null,
  null,
  "toxic-blowpipe",
  "mind-shield",
  "venator-bow",
  "dark-bow",
  "magic-shortbow-i",
  SCROLL,
  "divine-ranging-4",
  "achievement-cape",
  "ranging-cape",
  "herblore-cape",
  "divine-super-combat-4",
  "woodcutting-cape",
  "strength-cape",
  "cooking-cape",
];
// the user's 2nd attacker kit (2026-12-02): full ranged gear worn, and a 5-way melee switch, since the 2nd attacker
// needs no room for forcing or stall items
const DEFAULT_SECOND_WORN: readonly GearKind[] = [
  "void-ranger-helm",
  "dizanas-max-cape",
  "necklace-of-rupture",
  "3rd-age-bow",
  "elite-void-top",
  "elite-void-robe",
  "void-knight-gloves",
  "avernic-treads-max",
  "venator-ring",
];
const SUPER_COMBAT = POTIONS["divine-super-combat"][0];
const RANGING = POTIONS["divine-ranging"][0];
// the user's saved slots, with 8, 9, 12 and 13 free for the arrows
const DEFAULT_SECOND_INVENTORY: readonly (ItemKind | null)[] = [
  HORN,
  "amulet-of-rancour",
  "infernal-max-cape",
  SUPER_COMBAT,
  "dragon-claws",
  "void-melee-helm",
  "ultor-ring",
  SUPER_COMBAT,
  null,
  null,
  SUPER_COMBAT,
  SUPER_COMBAT,
  null,
  null,
  RANGING,
  RANGING,
  "dark-bow",
  "venator-bow",
  "magic-shortbow-i",
  RANGING,
  null,
  null,
  null,
  RANGING,
  null,
  null,
  null,
  RANGING,
];

const COMBAT_ITEMS: readonly ItemKind[] = [...WEAPONS, ...ARMOUR, SUPER_COMBAT, RANGING];
const SCROLLER_ITEMS: readonly ItemKind[] = [
  ...FORCING_ITEMS,
  "locator-orb",
  ...STALL_ITEMS,
  ...STALL_SHIELDS,
  ...SKILLCAPES,
  "pet-rock",
  "ba-scroll",
];

/**
 * Returns the items a seat's loadout must hold, which can move but not leave: the horn the game hands every attacker,
 * and the scroll the scroller needs (user).
 */
export function requiredItems(seat: LoadoutSeat): readonly ItemKind[] {
  return seat === "main" ? [HORN, SCROLL] : [HORN];
}

/** Returns whether a loadout can hold more than one of the item, which only potions allow (user). */
export function allowsCopies(kind: ItemKind): boolean {
  return isPotion(kind);
}

/** Returns the items a seat's loadout can hold besides the horn: combat gear, and the main's scroller items. */
export function loadoutItems(seat: LoadoutSeat): readonly ItemKind[] {
  return seat === "main" ? [...COMBAT_ITEMS, ...SCROLLER_ITEMS] : COMBAT_ITEMS;
}

/** Returns the user's loadout for the seat, which it has when none is set. */
export function defaultLoadout(seat: LoadoutSeat): AttackerLoadout {
  return seat === "main"
    ? { worn: DEFAULT_MAIN_WORN, inventory: DEFAULT_MAIN_INVENTORY }
    : { worn: DEFAULT_SECOND_WORN, inventory: DEFAULT_SECOND_INVENTORY };
}

/**
 * Returns a loadout read from saved or imported JSON for the seat, keeping only the items the seat can hold, one per
 * worn slot and one of each but potions (the worn one, else the first), and putting a missing required item in the
 * first free slot. A worn shield goes when a two-handed weapon is worn. Returns null for anything that isn't one.
 */
export function parseLoadout(value: unknown, seat: LoadoutSeat): AttackerLoadout | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { worn, inventory } = value as Record<string, unknown>;
  if (!Array.isArray(worn) || !Array.isArray(inventory)) {
    return null;
  }
  const allowed = new Set<unknown>([HORN, ...loadoutItems(seat)]);
  const bySlot = new Map(
    worn.filter((kind): kind is GearKind => allowed.has(kind) && isGear(kind)).map((kind) => [GEAR[kind].slot, kind]),
  );
  const shield = bySlot.get("shield");
  if (shield !== undefined && clashingSlot(shield, bySlot.get("weapon") ?? null) !== null) {
    bySlot.delete("shield");
  }
  const seen = new Set<ItemKind>(bySlot.values());
  const slots = padded(
    inventory.map((kind) => {
      if (!allowed.has(kind) || seen.has(kind as ItemKind)) {
        return null;
      }
      if (!allowsCopies(kind as ItemKind)) {
        seen.add(kind as ItemKind);
      }
      return kind as ItemKind;
    }),
  );
  for (const required of requiredItems(seat)) {
    const free = slots.indexOf(null);
    if (!slots.includes(required) && free !== -1) {
      slots[free] = required;
    }
  }
  return { worn: [...bySlot.values()], inventory: slots };
}

/** Parses each seat's loadout from JSON, dropping any seat that isn't valid. */
export function parseLoadouts(json: string): AttackerLoadouts {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return {};
  }
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const loadouts: Record<string, AttackerLoadout> = {};
  for (const seat of ["main", "second"] as const) {
    const loadout = parseLoadout((value as Record<string, unknown>)[seat], seat);
    if (loadout !== null) {
      loadouts[seat] = loadout;
    }
  }
  return loadouts;
}

/** Returns an attacker's loadout: their seat's own, or else its default. */
export function seatLoadout(options: Pick<GameOptions, "attackerLoadouts">, scroller: boolean): AttackerLoadout {
  const seat = scroller ? "main" : "second";
  return options.attackerLoadouts?.[seat] ?? defaultLoadout(seat);
}

/** Dresses the player in the loadout and fills their inventory slot by slot. */
export function applyLoadout(player: Player, { worn, inventory }: AttackerLoadout): void {
  worn.forEach((kind) => player.equipment.wear(kind));
  inventory.forEach((kind, slot) => kind !== null && player.inventory.put(slot, kind));
}

function padded(items: readonly (ItemKind | null)[]): (ItemKind | null)[] {
  const slots = items.slice(0, INVENTORY_SIZE);
  return [...slots, ...new Array<ItemKind | null>(INVENTORY_SIZE - slots.length).fill(null)];
}
