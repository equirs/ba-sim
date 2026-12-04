import type { Game } from "../game";
import { POTIONS, type ItemKind, type PotionDose, type PotionKind } from "./items";
import type { Player } from "../player/player";

// a divine potion deals this much on each dose, and refuses a player who wouldn't survive it (wiki)
const DIVINE_DAMAGE = 10;
const TOO_WEAK = "You need more hitpoints to survive the effects of the divine potion.";
const FINISHED = "You have finished your potion.";
// potions share a timer apart from food's, and don't delay attacks (wiki)
const POTION_DELAY = 3;
const MESSAGE_NAMES: Readonly<Record<PotionKind, string>> = {
  "divine-super-combat": "divine super combat potion",
  "divine-ranging": "divine ranging potion",
};

/**
 * Drinks a dose of the potion in the slot, which boosts the player's levels for the wave and leaves the next dose, or a
 * vial after the last. A drink within 3 ticks of the last does nothing.
 */
export function drinkPotion(game: Game, player: Player, slot: number): void {
  const dose = player.inventory.slots[slot];
  const potion = dose ? potionOf(dose) : null;
  if (potion === null || game.ticks < player.nextPotionOn) {
    return;
  }
  if (player.health.hitpoints <= DIVINE_DAMAGE) {
    game.message(TOO_WEAK, player);
    return;
  }
  const doses: readonly PotionDose[] = POTIONS[potion];
  const left = doses.length - 1 - doses.indexOf(dose as PotionDose);
  player.inventory.takeFrom(slot);
  player.inventory.put(slot, left === 0 ? "empty-vial" : doses[doses.length - left]!);
  player.drunk.add(potion);
  player.nextPotionOn = game.ticks + POTION_DELAY;
  player.health.queue({ amount: DIVINE_DAMAGE, landsOn: game.ticks, style: "damage" });
  game.message(`You drink some of your ${MESSAGE_NAMES[potion]}.`, player);
  game.message(left === 0 ? FINISHED : `You have ${left} dose${left === 1 ? "" : "s"} of potion left.`, player);
}

function potionOf(kind: ItemKind): PotionKind | null {
  const entry = Object.entries(POTIONS).find(([, doses]) => (doses as readonly ItemKind[]).includes(kind));
  return entry === undefined ? null : (entry[0] as PotionKind);
}
