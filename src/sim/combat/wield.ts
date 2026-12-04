import type { Game } from "../game";
import { isGear, isStackable, isStallShield } from "../items/items";
import type { Player } from "../player/player";
import type { EquipmentSlot } from "./gear";
import { stylesOf, WEAPONS } from "./weapons";

const NO_SPACE = "You don't have enough free inventory space to do that.";

/**
 * Wears the gear in the inventory slot. What it replaces takes its slot, and a two-handed clash's other item takes a
 * free one. A weapon change unlights the spec bar, and a stall shield shows its graphic. It drops the player's attack target but keeps the path to it, so an
 * attack clicked earlier in the tick only walks (log: attack then wield on one tick, twice).
 */
export function wield(game: Game, player: Player, slot: number): void {
  const { inventory, equipment } = player;
  const kind = inventory.slots[slot];
  if (kind === null || kind === undefined || !isGear(kind)) {
    return;
  }
  if (equipment.replacedBy(kind).length > 1 && inventory.freeSlots === 0) {
    game.message(NO_SPACE, player);
    return;
  }
  if (player.interaction?.kind === "attack") {
    player.interaction = null;
  }
  const weapon = equipment.weapon;
  const replaced = equipment.wear(kind, inventory.quantityAt(slot));
  inventory.takeFrom(slot);
  replaced.forEach((item, i) =>
    i === 0 ? inventory.put(slot, item.kind, item.quantity) : inventory.add(item.kind, item.quantity),
  );
  if (equipment.weapon !== weapon || equipment.weapon === kind) {
    player.spec.armed = false;
  }
  if (isStallShield(kind)) {
    player.appearance.graphic = { shield: kind, tick: game.ticks };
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
