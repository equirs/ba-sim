import { applyLoadout, type AttackerLoadout } from "./attacker-loadout";
import type { Role } from "../game";
import type { Player } from "./player";

/** Gives a teammate the items their role starts the wave with, where an attacker's come from their loadout. */
export function addStartingItems(player: Player, role: Role, loadout: AttackerLoadout | null = null): void {
  if (role === "attacker" && loadout !== null) {
    applyLoadout(player, loadout);
  }
  if (role === "healer") {
    player.inventory.add("healer-horn");
  }
  if (role === "collector") {
    player.inventory.add("collector-horn");
    player.inventory.add("collection-bag");
  }
}
