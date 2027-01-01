import type { Game } from "../game";
import { POTIONS, type ItemKind, type PotionDose, type PotionKind } from "./items";
import type { Player } from "../player/player";

// a divine potion deals this much on each dose, and refuses a player who wouldn't survive it
const DIVINE_DAMAGE = 10;
const TOO_WEAK = "You need more hitpoints to survive the effects of the divine potion.";
const FINISHED = "You have finished your potion.";
// potions share a timer apart from food's, and don't delay attacks
const POTION_DELAY = 3;
/** How long a divine potion holds its boost, after which the levels return to normal (5 minutes). */
export const DIVINE_TICKS = 500;
const MESSAGE_NAMES: Readonly<Record<PotionKind, string>> = {
  "divine-super-combat": "divine super combat potion",
  "divine-ranging": "divine ranging potion",
};

/**
 * Drinks a dose of the potion in the slot, which boosts the player's levels for 5 minutes and leaves the next dose, or
 * a vial after the last. A drink within 3 ticks of the last does nothing.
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
  // a new dose starts the boost's time over
  player.drunkOn.delete(potion);
  player.drunkOn.set(potion, game.ticks);
  player.nextPotionOn = game.ticks + POTION_DELAY;
  player.appearance.play("drink", game.ticks);
  player.appearance.showGraphic("divine-potion", game.ticks);
  player.health.queue({ amount: DIVINE_DAMAGE, landsOn: game.ticks, style: "damage" });
  game.message(`You drink some of your ${MESSAGE_NAMES[potion]}.`, player);
  game.message(left === 0 ? FINISHED : `You have ${left} dose${left === 1 ? "" : "s"} of potion left.`, player);
}

/** Returns the potions whose boosts hold on the tick. */
export function boostingPotions(player: Player, tick: number): ReadonlySet<PotionKind> {
  return new Set([...player.drunkOn.keys()].filter((potion) => boostTicksLeft(player, potion, tick) > 0));
}

/** Returns how many ticks the potion's boost holds for after the tick, or 0 once it has run out. */
export function boostTicksLeft(player: Player, potion: PotionKind, tick: number): number {
  const drunkOn = player.drunkOn.get(potion);
  return drunkOn === undefined ? 0 : Math.max(0, drunkOn + DIVINE_TICKS - tick);
}

function potionOf(kind: ItemKind): PotionKind | null {
  const entry = Object.entries(POTIONS).find(([, doses]) => (doses as readonly ItemKind[]).includes(kind));
  return entry === undefined ? null : (entry[0] as PotionKind);
}
