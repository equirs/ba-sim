import type { Target } from "../commands/commands";
import type { Command } from "../commands/commands";
import type { Game } from "../game";
import type { Healer } from "../penance/healers/healer";
import { holdsVial } from "./healing-vial";
import { ITEM_NAMES, POISON_FOODS, type HealerStock, type PoisonFood } from "./items";
import type { Player } from "../player/player";
import { interfaceHoldsAction } from "../player/interfaces";
import { isNextTo, reachActor } from "../player/reach";
import { checkPoison } from "../wave/food-calls";

const FOOD_TAKE_AMOUNT = 5;

/** Operates the healer dispenser, which adds a vial if needed and fills free slots with tofu, worms and meat in turn. */
export function stockPoison(game: Game, player: Player): void {
  if (!holdsVial(player)) {
    player.inventory.add("vial");
  }
  const free = player.inventory.freeSlots;
  for (let i = 0; i < free; i++) {
    player.inventory.add(POISON_FOODS[i % POISON_FOODS.length]!);
  }
  player.appearance.play("stock", game.ticks);
  game.message("You fill up your inventory with poisoned food from the dispenser.", player);
}

/** Takes a vial or five of one food, as far as free slots allow. */
export function takePoison(game: Game, player: Player, item: HealerStock): void {
  const amount = item === "vial" ? 1 : FOOD_TAKE_AMOUNT;
  for (let i = 0; i < amount; i++) {
    player.inventory.add(item);
  }
  player.appearance.play("stock", game.ticks);
  if (item !== "vial") {
    // the game spells it this way
    game.message(`You take some ${ITEM_NAMES[item]} from the dispensor.`, player);
  }
}

/**
 * Uses the target's food once the player can reach its healer, or else keeps walking to it. The path only updates when
 * it runs out, so clicking again gets to a moving healer sooner.
 */
export function tryFeed(game: Game, player: Player, target: Extract<Target, { kind: "healer" }>): void {
  const healer = game.healers.living(target.id);
  if (healer === undefined || player.inventory.count(target.food) === 0) {
    player.interaction = null;
    player.stop();
    return;
  }
  reachActor(game, player, healer, () => feed(game, player, healer, target.food));
}

/**
 * Checks the call for food whose player ends their turn next to the healer. The game does this before the arrive delay,
 * so the food can land a tick later, after a call change, and still count for the old call.
 */
export function checkPendingFood(game: Game, player: Player): void {
  const target = player.interaction;
  const healer = target?.kind === "healer" ? game.healers.living(target.id) : undefined;
  const checks =
    healer !== undefined && !interfaceHoldsAction(game, player) && isNextTo(player.position, healer.position);
  player.poisonCheck = checks ? checkPoison(game) : null;
}

function feed(game: Game, player: Player, healer: Healer, food: PoisonFood): void {
  const now = checkPoison(game);
  const check = player.poisonCheck?.on === game.ticks - 1 ? player.poisonCheck : now;
  player.interaction = null;
  player.stop();
  player.inventory.remove(food);
  // food checked against the old call says nothing about the new one
  if (check.callIndex === now.callIndex) {
    game.horns.tryOut(player, food, check.call, POISON_FOODS);
  }
  if (food === check.call) {
    game.healers.feed(game, healer, check);
  } else {
    game.message("<col=ef1020>That's the wrong type of poisoned food to use! Penalty!</col>", player);
  }
}

/**
 * Casts alchemy with a healer's explorer's ring, which needs no runes. The horn gives 0 gp, so it only frees its slot.
 * What other items do is unverified, so they do nothing.
 */
export function alch(game: Game, player: Player, { spell, slot }: Extract<Command, { type: "alch" }>): void {
  const isHealer = game.participants.some((seat) => seat.player === player && seat.role === "healer");
  const item = player.inventory.slots[slot];
  if (!isHealer || item === null || item === undefined) {
    return;
  }
  if (item === "healer-horn") {
    player.inventory.takeFrom(slot);
    player.alchedOn = game.ticks;
    player.appearance.play(spell === "low" ? "low-alch" : "high-alch", game.ticks);
  } else {
    game.message("Nothing interesting happens.", player);
  }
}
