import type { EquipmentSlot } from "../../sim/combat/gear";
import type { GameOptions } from "../../sim/game-options";
import type { ItemKind } from "../../sim/items/items";
import { SEAT_ROLES, type Seat } from "../../sim/player/scroll-order";

/** Gear the equipment tab only shows, by slot. The sim doesn't let the player take it off. */
export type FixedGear = Partial<Readonly<Record<EquipmentSlot, ItemKind>>>;

/** Returns the seat's fixed gear: the ring healers cast alchemy with, and the defender's hammer if they brought one. */
export function fixedGear(seat: Seat, { hammerEquipped }: Pick<GameOptions, "hammerEquipped">): FixedGear {
  switch (SEAT_ROLES[seat]) {
    case "healer":
      return { ring: "explorers-ring-4" };
    case "defender":
      return hammerEquipped ? { weapon: "imcando-hammer" } : {};
    default:
      return {};
  }
}
