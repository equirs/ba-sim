import { finishConverting } from "../cannon/converter";
import { asksToDestroy, openDestroyConfirm } from "./destroy-confirm";
import { takeEgg } from "../cannon/egg-pickup";
import type { Game } from "../game";
import { FOODS, isFood, isPoisonFood, ITEM_NAMES, type Food, type ItemKind, isEgg } from "./items";
import type { Player } from "../player/player";
import { finishStall } from "./stall-items";
import { sameTile, type Tile } from "../tile";
import { REPAIR_TICKS } from "../timings";
import { MAX_TRAP_CHARGES, type Trap } from "../wave/trap";

const FOOD_TAKE_AMOUNT = 5;

/** Operates the dispenser, which fills free slots with crackers, tofu and worms in turn. */
export function stock(game: Game, player: Player): void {
  const free = player.inventory.freeSlots;
  for (let i = 0; i < free; i++) {
    player.inventory.add(FOODS[i % FOODS.length]!);
  }
  player.appearance.play("stock", game.ticks);
  game.message("You fill up your inventory with food from the dispenser.", player);
}

/** Takes five of one food, as far as free slots allow. */
export function takeFood(game: Game, player: Player, food: Food): void {
  for (let i = 0; i < FOOD_TAKE_AMOUNT; i++) {
    player.inventory.add(food);
  }
  player.appearance.play("stock", game.ticks);
  // the game spells it this way
  game.message(`You take some ${ITEM_NAMES[food]} from the dispensor.`, player);
}

/** Ends the player's activity. A finished repair charges the trap. */
export function finishActivity(game: Game, player: Player): void {
  const activity = player.activity;
  player.activity = null;
  if (activity?.kind === "convert") {
    finishConverting(game, player);
  }
  if (activity?.kind === "repair") {
    player.inventory.remove("logs");
    activity.trap.charges = MAX_TRAP_CHARGES;
  }
  if (activity?.kind === "stall") {
    finishStall(game, player, activity.stall);
  }
}

function isDroppable(kind: ItemKind): boolean {
  return !["horn", "healer-horn", "collector-horn", "collection-bag"].includes(kind) && !asksToDestroy(kind);
}

/** Drops the item in the slot onto the player's tile. Food is good if it matches the current call. */
export function drop(game: Game, player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind === null || kind === undefined || !isDroppable(kind)) {
    return;
  }
  player.inventory.takeFrom(slot);
  const good = isFood(kind) && kind === game.call;
  game.ground.add({ kind, tile: player.position, good, dropped: { by: player, on: game.ticks } });
}

/**
 * Destroys food of the kind in the slot. The game deletes the first food of that kind, not the clicked one, so
 * clicking the same slot repeatedly keeps destroying. Other items open a destroy confirm.
 */
export function destroy(player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind !== null && kind !== undefined && (isFood(kind) || isPoisonFood(kind))) {
    player.inventory.remove(kind);
  } else {
    openDestroyConfirm(player, slot);
  }
}

export function take(game: Game, player: Player, at: Tile, kind: ItemKind): void {
  if (isEgg(kind)) {
    takeEgg(game, player, at, kind);
    return;
  }
  const item = game.ground.takeOldest(at, kind, { player, tick: game.ticks });
  if (item === null) {
    return;
  }
  if (!player.inventory.add(kind)) {
    game.ground.add(item);
    game.message("You don't have enough inventory space.", player);
  } else if (!sameTile(player.position, at)) {
    player.appearance.play("reach", game.ticks);
  }
}

export function startRepair(game: Game, player: Player, trap: Trap): void {
  if (!trap.canStartRepair(game.ticks)) {
    game.message("The trap doesn't need fixing.", player);
  } else if (player.inventory.count("logs") === 0) {
    game.message("You need some ordinary logs to fix the traps.", player);
  } else if (!game.options.hammerEquipped && player.inventory.count("hammer") === 0) {
    game.message("You need a hammer to fix the trap.", player);
  } else {
    player.activity = { kind: "repair", trap, finishesOn: game.ticks + REPAIR_TICKS };
    player.appearance.play("repair", game.ticks);
  }
}
