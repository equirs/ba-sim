import { foodQuality, itemName } from "../log/target-label";
import { at, record } from "../log/wave-log";
import { finishConverting } from "../cannon/converter";
import { asksToDestroy, openDestroyConfirm } from "./destroy-confirm";
import { finishSpring } from "./healing-vial";
import { takeEgg } from "../cannon/egg-pickup";
import { refusesRole } from "../commands/role-refusal";
import type { Game } from "../game";
import { FOODS, isFood, isPoisonFood, ITEM_NAMES, type Food, type ItemKind, isEgg } from "./items";
import type { Player } from "../player/player";
import { finishStall } from "./stall-items";
import { sameTile, type Tile } from "../tile";
import { REPAIR_TICKS } from "../timings";
import { TRAP_CHARGES } from "../../ba-sim/mechanics";
import type { Trap } from "../wave/trap";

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
  if (activity?.kind === "spring") {
    finishSpring(game, player, activity.use);
  }
  if (activity?.kind === "repair") {
    player.inventory.remove("logs");
    activity.trap.charges = TRAP_CHARGES;
    record(game, player, `repairs the ${activity.trap.name}`, "item");
  }
  if (activity?.kind === "stall") {
    record(game, player, `finishes ${activity.stall.replaceAll("-", " ")}`, "stall");
    finishStall(game, player, activity.stall);
  }
}

function isDroppable(kind: ItemKind): boolean {
  return !["horn", "healer-horn", "collector-horn", "collection-bag"].includes(kind) && !asksToDestroy(kind);
}

/** Drops the item in the slot onto the player's tile. Food is good if it matches the player's call. */
export function drop(game: Game, player: Player, slot: number): void {
  const kind = player.inventory.slots[slot];
  if (kind === null || kind === undefined || !isDroppable(kind)) {
    return;
  }
  player.inventory.takeFrom(slot);
  const good = isFood(kind) && kind === game.foodCalls.heldBy(player, game.call, game.ticks);
  game.ground.add({ kind, tile: player.position, good, dropped: { by: player, on: game.ticks } });
  record(game, player, `drops ${foodQuality({ kind, good })}${itemName(kind)} at ${at(player.position)}`, "item");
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

export function take(game: Game, player: Player, from: Tile, kind: ItemKind): void {
  if (isEgg(kind)) {
    takeEgg(game, player, from, kind);
    return;
  }
  const item = game.ground.takeOldest(from, kind, { player, tick: game.ticks });
  if (item === null) {
    return;
  }
  if (!player.inventory.add(kind)) {
    game.ground.add(item);
    game.message("You don't have enough inventory space.", player);
    return;
  }
  record(game, player, `picks up ${itemName(kind)} at ${at(from)}`, "item");
  if (!sameTile(player.position, from)) {
    player.appearance.play("reach", game.ticks);
  }
}

/** Starts a defender's repair of a broken or used trap, given logs and a hammer. */
export function startRepair(game: Game, player: Player, trap: Trap): void {
  if (refusesRole(game, player, "defender", "trap")) {
    return;
  }
  if (!trap.canStartRepair(game.ticks)) {
    game.message("The trap doesn't need fixing.", player);
  } else if (player.inventory.count("logs") === 0) {
    game.message("You need some ordinary logs to fix the traps.", player);
  } else if (!game.options.hammerEquipped && player.inventory.count("hammer") === 0) {
    game.message("You need a hammer to fix the trap.", player);
  } else {
    player.activity = { kind: "repair", trap, finishesOn: game.ticks + REPAIR_TICKS };
    player.appearance.play("repair", game.ticks);
    record(game, player, `starts repairing the ${trap.name}`, "item");
  }
}
