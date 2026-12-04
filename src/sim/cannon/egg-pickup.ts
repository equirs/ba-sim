import type { Game } from "../game";
import type { EggItem } from "../items/items";
import type { Player } from "../player/player";
import type { Tile } from "../tile";

/** The eggs the collection bag holds. The largest logged empty is 8, seen 3 times. */
const BAG_CAPACITY = 8;
// a wrong egg's splat lands a tick after the pickup (logs)
const WRONG_EGG_DAMAGE = 5;

/**
 * Takes an egg off the floor into the bag, or the inventory once the bag is full. An egg of another color than the call
 * explodes.
 */
export function takeEgg(game: Game, player: Player, at: Tile, kind: EggItem): void {
  const collector = game.participants.find((seat) => seat.player === player)?.role === "collector";
  if (!collector) {
    game.message("Only the Collector can pick up penance eggs.", player);
    return;
  }
  const item = game.ground.takeOldest(at, kind, { player, tick: game.ticks });
  if (item === null) {
    return;
  }
  if (kind !== game.eggCall) {
    game.message("The egg exploded.", player);
    player.health.queue({ amount: WRONG_EGG_DAMAGE, landsOn: game.ticks + 1, style: "damage" });
  } else if (player.eggBag.length < BAG_CAPACITY) {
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
