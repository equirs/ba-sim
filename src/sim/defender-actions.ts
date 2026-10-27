import type { Game } from "./game";
import { FOODS, isFood, type ItemKind } from "./items";
import type { Player } from "./player";
import type { Tile } from "./tile";
import { DISPENSE_TICKS, REPAIR_TICKS } from "./timings";
import { MAX_TRAP_CHARGES, type Trap } from "./trap";

/** Operates the dispenser, which hands over food when the stall ends. */
export function stock(game: Game, player: Player): void {
  player.activity = { kind: "stock", finishesOn: game.ticks + DISPENSE_TICKS };
}

/** Ends the player's activity: repairs the trap, or fills free slots with crackers, tofu and worms in turn. */
export function finishActivity(game: Game, player: Player): void {
  const activity = player.activity;
  player.activity = null;
  if (activity?.kind === "repair") {
    player.inventory.remove("logs");
    activity.trap.charges = MAX_TRAP_CHARGES;
  } else if (activity?.kind === "stock") {
    const free = player.inventory.freeSlots;
    for (let i = 0; i < free; i++) {
      player.inventory.add(FOODS[i % FOODS.length]!);
    }
    game.message("You fill up your inventory with food from the dispenser.");
  }
}

/** Drops the item in the slot onto the player's tile. Food is good if it matches the current call. */
export function drop(game: Game, player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind === null || kind === undefined || kind === "horn") {
    return;
  }
  player.inventory.takeFrom(slot);
  game.ground.add({ kind, tile: player.position, good: isFood(kind) && kind === game.call });
}

/**
 * Destroys food of the kind in the slot. The game deletes the first food of that kind, not the clicked one, so
 * clicking the same slot repeatedly keeps destroying.
 */
export function destroy(player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind !== null && kind !== undefined && isFood(kind)) {
    player.inventory.remove(kind);
  }
}

export function take(game: Game, player: Player, at: Tile, kind: ItemKind): void {
  const item = game.ground.takeOldest(at, kind);
  if (item === null) {
    return;
  }
  if (!player.inventory.add(kind)) {
    game.ground.add(item);
    game.message("You don't have enough inventory space.");
  }
}

export function startRepair(game: Game, player: Player, trap: Trap): void {
  if (!trap.needsRepair) {
    game.message("The trap doesn't need fixing.");
  } else if (player.inventory.count("logs") === 0) {
    game.message("You need some logs to fix the trap.");
  } else if (!game.options.hammerEquipped && player.inventory.count("hammer") === 0) {
    game.message("You need a hammer to fix the trap.");
  } else {
    player.activity = { kind: "repair", trap, finishesOn: game.ticks + REPAIR_TICKS };
  }
}

