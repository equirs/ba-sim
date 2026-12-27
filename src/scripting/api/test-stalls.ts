import type { InputQueue } from "../../sim/controller";
import { STALL_ITEMS, STALL_SHIELDS, type GearKind, type ItemKind } from "../../sim/items/items";
import { CAPE_STALLS, ITEM_STALLS, SHIELD_STALLS } from "../../sim/items/stall-items";
import type { Player } from "../../sim/player/player";
import { canStall, stallClicks } from "./stall-clicks";
import { Clicks } from "./clicks";
import type { StallName } from "../../sim/wave/stalls";

// the item or cape that starts the stall
function stallItem(name: StallName): { readonly cape: GearKind | undefined; readonly item: ItemKind | undefined } {
  const cape = (Object.keys(CAPE_STALLS) as GearKind[]).find((kind) => CAPE_STALLS[kind] === name);
  const item =
    STALL_ITEMS.find((kind) => ITEM_STALLS[kind].stall === name) ??
    STALL_SHIELDS.find((kind) => SHIELD_STALLS[kind] === name);
  return { cape, item };
}

/** Queues the clicks that start the stall, for tests. Gives the player the stall's item first if they lack it. */
export function pushStall(input: InputQueue, player: Player, name: StallName): void {
  if (!canStall(player, name)) {
    const { cape, item } = stallItem(name);
    if (cape !== undefined) {
      player.equipment.wear(cape);
    } else if (item !== undefined) {
      player.inventory.add(item);
    }
  }
  const steps = stallClicks(player, new Clicks(player), name);
  if (steps?.length !== 1) {
    throw new Error(`the ${name} stall doesn't start with one tick's clicks`);
  }
  steps[0]!.forEach((click) => input.push(click));
}
