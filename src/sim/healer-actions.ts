import type { Target } from "./commands";
import type { Game } from "./game";
import type { Healer } from "./healers/healer";
import { ITEM_NAMES, POISON_FOODS, type HealerStock, type PoisonFood } from "./items";
import type { Player } from "./player";
import { reachActor } from "./reach";

const FOOD_TAKE_AMOUNT = 5;

/** Operates the healer dispenser, which adds a vial if needed and fills free slots with tofu, worms and meat in turn. */
export function stockPoison(game: Game, player: Player): void {
  if (player.inventory.count("vial") === 0) {
    player.inventory.add("vial");
  }
  const free = player.inventory.freeSlots;
  for (let i = 0; i < free; i++) {
    player.inventory.add(POISON_FOODS[i % POISON_FOODS.length]!);
  }
  player.animation = { kind: "stock", tick: game.ticks };
  game.message("You fill up your inventory with poisoned food from the dispenser.", player);
}

/** Takes a vial or five of one food, as far as free slots allow. */
export function takePoison(game: Game, player: Player, item: HealerStock): void {
  const amount = item === "vial" ? 1 : FOOD_TAKE_AMOUNT;
  for (let i = 0; i < amount; i++) {
    player.inventory.add(item);
  }
  player.animation = { kind: "stock", tick: game.ticks };
  // the game spells it this way
  game.message(`You take some ${ITEM_NAMES[item]} from the dispensor.`, player);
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
  reachActor(game, player, healer, () => {
    if (game.ticks >= player.nextFoodOn) {
      feed(game, player, healer, target.food);
    }
  });
}

function feed(game: Game, player: Player, healer: Healer, food: PoisonFood): void {
  // moving this tick or last holds the player for a tick after the food, so the next one takes 2 ticks
  const held = player.movedLastTick || player.foodDelayedByArrival;
  player.nextFoodOn = game.ticks + (held ? 2 : 1);
  player.foodDelayedByArrival = false;
  player.interaction = null;
  player.stop();
  player.inventory.remove(food);
  if (food === game.poisonCall) {
    healer.eatFood(game.ticks);
  } else {
    game.message("That's the wrong type of poisoned food to use! Penalty!", player);
  }
}
