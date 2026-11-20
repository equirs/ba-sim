import { FORCING_KITS, POTIONS, SKILLCAPES, STALL_ITEMS, type ForcingKit, type GearKind } from "./items";
import type { Role } from "./game";
import type { Player } from "./player";

// the user's attacker loadout for now: the ranged neck and the melee ring worn with the ranged void set
const ATTACKER_WORN: readonly GearKind[] = [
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
// switches carried in the inventory, whose slots are a stand-in
const ATTACKER_CARRIED: readonly GearKind[] = [
  "dragon-claws",
  "magic-shortbow-i",
  "dark-bow",
  "venator-bow",
  "void-melee-helm",
  "toxic-blowpipe",
  "amulet-of-rancour",
  "scorching-bow",
];

/** What the scroller brings besides their role's items. */
export interface ScrollerItems {
  readonly forcingKit?: ForcingKit;
}

/**
 * Gives a teammate the items their role starts the wave with. The scroller also brings the scroll, stall items and
 * skillcapes, after any forcing items. Their slots are a stand-in.
 */
export function addStartingItems(player: Player, role: Role, scroller: ScrollerItems | null = null): void {
  if (role === "attacker") {
    player.inventory.add("attacker-horn");
    ATTACKER_WORN.forEach((kind) => player.equipment.wear(kind));
    ATTACKER_CARRIED.forEach((kind) => player.inventory.add(kind));
  }
  if (scroller !== null) {
    if (scroller.forcingKit !== undefined) {
      FORCING_KITS[scroller.forcingKit].forEach((kind) => player.inventory.add(kind));
    }
    [...STALL_ITEMS, ...SKILLCAPES, "ba-scroll" as const].forEach((kind) => player.inventory.add(kind));
  }
  if (role === "attacker") {
    player.inventory.add(POTIONS["divine-super-combat"][0]);
    player.inventory.add(POTIONS["divine-ranging"][0]);
  }
  if (role === "healer") {
    player.inventory.add("healer-horn");
  }
  if (role === "collector") {
    player.inventory.add("collector-horn");
    player.inventory.add("collection-bag");
  }
}
