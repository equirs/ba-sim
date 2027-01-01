import { breakInterfaces } from "../player/interfaces";
import { itemName } from "../log/target-label";
import { record, subjectName } from "../log/wave-log";
import type { Command } from "../commands/commands";
import type { Game } from "../game";
import type { EggItem } from "../items/items";
import type { Player } from "../player/player";
import type { EggColor } from "./cannon";

const LOADED_AS: Record<EggItem, EggColor> = { "red-egg": "red", "green-egg": "green", "blue-egg": "blue" };
// the game's words for each egg. Only explosive is confirmed
const FULL_NAMES: Record<EggItem, string> = { "red-egg": "explosive", "green-egg": "poison", "blue-egg": "stun" };
const EGG_ITEMS = Object.keys(LOADED_AS) as EggItem[];

/** Fires an egg from the launcher the player has open, which stalls them for its flight. */
export function shootEgg(game: Game, player: Player, { egg, at }: Extract<Command, { type: "fire" }>): void {
  if (player.launcher === null) {
    return;
  }
  const stall = game.cannon.fire(game, { by: player, from: player.launcher, color: egg, at });
  if (stall !== null) {
    record(game, player, `fires a ${egg} egg at ${subjectName(game, game.cannon.shots.at(-1)!.target)}`, "combat");
    breakInterfaces(game, "shot");
    player.stop();
    player.activity = { kind: "shoot", color: egg, at, finishesOn: game.ticks + stall };
    player.appearance.play("shoot", game.ticks);
  }
}

/**
 * Moves the player's eggs into the launchers' shared count, as many of each color as fit. The collection bag's eggs go
 * in before the inventory's, as one log shows.
 */
export function loadHopper(game: Game, player: Player): void {
  let loadedAny = false;
  for (const item of EGG_ITEMS) {
    const bagged = player.eggBag.filter((egg) => egg === item).length;
    const carried = bagged + player.inventory.count(item);
    const fitting = game.cannon.load(LOADED_AS[item], carried, game.schedule.holdsCannonEvents(game.ticks));
    takeFromBag(player, item, Math.min(fitting, bagged));
    for (let i = bagged; i < fitting; i++) {
      player.inventory.remove(item);
    }
    loadedAny ||= fitting > 0;
    if (fitting > 0) {
      record(game, player, `loads ${fitting} × ${itemName(item)}`, "item");
    }
    if (carried > fitting) {
      game.message(`You can't load any more ${FULL_NAMES[item]} eggs.`, player);
    }
  }
  if (loadedAny) {
    breakInterfaces(game, "load");
    game.message("You load the hopper.", player);
    player.appearance.play("reach", game.ticks);
  }
}

/** Loads one egg from the inventory, as using it on the hopper does. Returns whether it fit. */
export function loadOneEgg(game: Game, player: Player, item: EggItem): boolean {
  if (player.inventory.count(item) === 0) {
    return false;
  }
  if (game.cannon.load(LOADED_AS[item], 1, game.schedule.holdsCannonEvents(game.ticks)) === 0) {
    game.message(`You can't load any more ${FULL_NAMES[item]} eggs.`, player);
    return false;
  }
  player.inventory.remove(item);
  record(game, player, `loads 1 × ${itemName(item)}`, "item");
  breakInterfaces(game, "load");
  game.message("You load the hopper.", player);
  player.appearance.play("reach", game.ticks);
  return true;
}

/** Returns whether the item is an egg the hopper takes. */
export function isEggItem(item: string): item is EggItem {
  return item in LOADED_AS;
}

function takeFromBag(player: Player, item: EggItem, count: number): void {
  let left = count;
  player.eggBag = player.eggBag.filter((egg) => egg !== item || left-- <= 0);
}
