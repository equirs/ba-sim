import { FORCING_KITS, type ForcingKit, type GearKind } from "./items";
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

/** Gives a teammate the items their role starts the wave with, and an attacker the forcing items, if any. */
export function addStartingItems(player: Player, role: Role, forcingKit?: ForcingKit): void {
  if (role === "attacker") {
    player.inventory.add("attacker-horn");
    ATTACKER_WORN.forEach((kind) => player.equipment.wear(kind));
    ATTACKER_CARRIED.forEach((kind) => player.inventory.add(kind));
    if (forcingKit !== undefined) {
      FORCING_KITS[forcingKit].forEach((kind) => player.inventory.add(kind));
    }
  }
  if (role === "healer") {
    player.inventory.add("healer-horn");
  }
  if (role === "collector") {
    player.inventory.add("collector-horn");
    player.inventory.add("collection-bag");
  }
}
