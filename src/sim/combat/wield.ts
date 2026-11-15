import type { Game } from "../game";
import { isGear, isStackable } from "../items";
import type { Player } from "../player";
import type { EquipmentSlot } from "./gear";
import { stylesOf, WEAPONS } from "./weapons";

const NO_SPACE = "You don't have enough free inventory space to do that.";

/**
 * Wears the gear in the inventory slot, which takes the place of what was worn there. A weapon switch unlights the spec
 * bar. It drops the player's attack target but keeps the path to it, so an attack clicked earlier in the tick only walks
 * (log: attack then wield on one tick, twice).
 */
export function wield(player: Player, slot: number): void {
  const { inventory, equipment } = player;
  const kind = inventory.slots[slot];
  if (kind === null || kind === undefined || !isGear(kind)) {
    return;
  }
  if (player.interaction?.kind === "attack") {
    player.interaction = null;
  }
  const replaced = equipment.wear(kind, inventory.quantityAt(slot));
  inventory.takeFrom(slot);
  if (replaced !== null) {
    inventory.put(slot, replaced.kind, replaced.quantity);
  }
  if (equipment.weapon === kind) {
    player.spec.armed = false;
  }
}

/** Moves the worn item into the inventory, if there is room. */
export function takeOff(game: Game, player: Player, slot: EquipmentSlot): void {
  const { inventory, equipment } = player;
  const worn = equipment.get(slot);
  if (worn === null) {
    return;
  }
  const stacks = isStackable(worn.kind) && inventory.count(worn.kind) > 0;
  if (!stacks && inventory.freeSlots === 0) {
    game.message(NO_SPACE, player);
    return;
  }
  equipment.takeOff(slot);
  inventory.add(worn.kind, worn.quantity);
  if (slot === "weapon") {
    player.spec.armed = false;
  }
}

/** Lights or unlights the spec bar of the weapon worn, if it has a special attack. It lights short of energy too (log). */
export function toggleSpec(player: Player): void {
  const weapon = player.equipment.weapon;
  if (weapon !== null && WEAPONS[weapon].specCost !== null) {
    player.spec.armed = !player.spec.armed;
  }
}

/** Picks a combat tab button, which a weapon without that button ignores. */
export function pickStyle(player: Player, button: number): void {
  if ((stylesOf(player.equipment.weapon)[button] ?? null) !== null) {
    player.attackStyle = button;
  }
}
