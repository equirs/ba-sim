import type { Command } from "../commands";
import { STALL_ITEMS, STALL_SHIELDS, type GearKind } from "../items";
import type { Player } from "../player";
import { CAPE_STALLS, ITEM_STALLS, SHIELD_STALLS } from "../stall-items";
import type { StallName } from "../stalls";
import type { Clicks } from "./clicks";

/**
 * Returns the clicks that start the stall with the player's own item: a stall item's option, a shield's Wield, or a
 * cape's emote, wearing the cape first if it's carried. Without the item, the stall goes as is.
 */
export function stallClicks(player: Player, clicks: Clicks, name: StallName): Command[] {
  const item = STALL_ITEMS.find((kind) => ITEM_STALLS[kind].stall === name);
  if (item !== undefined && player.inventory.count(item) > 0) {
    return clicks[ITEM_STALLS[item].option](item);
  }
  const shield = STALL_SHIELDS.find((kind) => SHIELD_STALLS[kind] === name);
  if (shield !== undefined && player.inventory.count(shield) > 0) {
    return clicks.wield(shield);
  }
  const cape = Object.entries(CAPE_STALLS).find(([, stall]) => stall === name)?.[0] as GearKind | undefined;
  if (cape !== undefined && player.equipment.get("cape")?.kind === cape) {
    return [clicks.capeEmote()];
  }
  if (cape !== undefined && player.inventory.count(cape) > 0) {
    return [...clicks.wield(cape), clicks.capeEmote()];
  }
  return [clicks.stall(name)];
}
