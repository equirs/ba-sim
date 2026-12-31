import { itemName } from "../log/target-label";
import { at, record } from "../log/wave-log";
import type { Game } from "../game";
import { hurtPlayer } from "../health/hurt-player";
import { EGG_ITEMS, type EggItem } from "../items/items";
import type { Player } from "../player/player";
import type { Tile } from "../tile";
import { bagCapacity } from "./collector-level";

// a wrong egg's splat lands a tick after the pickup
const WRONG_EGG_DAMAGE = 5;

/**
 * Takes an egg off the floor into the bag, or the inventory once the bag is full. An egg of another color than the call
 * explodes.
 */
export function takeEgg(game: Game, player: Player, from: Tile, kind: EggItem): void {
  const collector = game.participants.find((seat) => seat.player === player)?.role === "collector";
  if (!collector) {
    game.message("Only the Collector can pick up penance eggs.", player);
    return;
  }
  const item = game.ground.takeOldest(from, kind, { player, tick: game.ticks });
  if (item === null) {
    return;
  }
  game.horns.tryOut(player, kind, game.eggCall, EGG_ITEMS);
  record(game, player, `picks up ${itemName(kind)} at ${at(from)}`, "item");
  if (kind !== game.eggCall) {
    game.message("The egg exploded.", player);
    hurtPlayer(game, player, { amount: WRONG_EGG_DAMAGE, landsOn: game.ticks + 1, style: "damage" });
  } else if (player.eggBag.length < bagCapacity(game.options)) {
    player.eggBag.push(kind);
  } else if (!player.inventory.add(kind)) {
    game.ground.add(item);
    game.message("You don't have enough inventory space.", player);
  }
}

/** Moves the bag's eggs into the inventory, as many as fit. */
export function emptyBag(game: Game, player: Player): void {
  if (player.eggBag.length === 0) {
    game.message("The bag is empty.", player);
    return;
  }
  player.eggBag = player.eggBag.filter((egg) => !player.inventory.add(egg));
}
