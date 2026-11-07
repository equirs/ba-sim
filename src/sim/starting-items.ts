import type { Role } from "./game";
import type { Player } from "./player";

/** Gives a teammate the items their role starts the wave with. */
export function addStartingItems(player: Player, role: Role): void {
  if (role === "healer") {
    player.inventory.add("healer-horn");
  }
  if (role === "collector") {
    player.inventory.add("collector-horn");
    player.inventory.add("collection-bag");
  }
}
