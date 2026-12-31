import type { Game } from "../game";
import { shownNuffsInterface } from "../items/nuffs-certificate";
import type { ScrollerInterfaces } from "../wave/scroller-interfaces";
import type { Player } from "./player";
import { scrolls } from "./scroll-order";

/** Returns the player's open and queued interfaces. The scroller's are the wave's, since they hold it. */
export function interfacesOf(game: Game, player: Player): ScrollerInterfaces {
  return scrolls(game, player) ? game.schedule.interfaces : player.interfaces;
}

/** Returns whether the player has an interface open, which holds their pending action but not their walk to it. */
export function interfaceHoldsAction(game: Game, player: Player): boolean {
  const { destroyConfirm, pinPadOpenedOn } = player;
  return (
    interfacesOf(game, player).open !== null ||
    shownNuffsInterface(player, game.ticks) !== null ||
    pinPadOpenedOn !== null ||
    (destroyConfirm !== null && destroyConfirm.destroysOn === null)
  );
}

/** Queues a break of every player's interface, as a penance death, a shot or a hopper load does. */
export function breakInterfaces(game: Game): void {
  game.schedule.interfaces.queueBreak(game.ticks);
  breakTeammates(game);
}

/** Closes the scroller's Nuff's certificate and PIN pad, whose place an interface their queue opens takes. */
export function replaceMainModals(game: Game): void {
  if (game.schedule.interfaces.open !== null) {
    game.participants.filter(({ scroller }) => scroller).forEach(({ player }) => player.closeMainModals());
  }
}

/** Runs a teammate's queue at the start of their turn, unless they're busy. Unlike the scroller's, it holds nothing. */
export function runTeammateQueue(game: Game, player: Player): void {
  const { activity, interfaces } = player;
  if (activity !== null && activity.finishesOn > game.ticks) {
    return;
  }
  const { open } = interfaces;
  if (interfaces.process(game.ticks) && interfaces.open !== open) {
    player.closeMainModals();
  }
}

/** Queues a break of the interfaces of the scroller's teammates, e.g. for a call change. The schedule queues the scroller's. */
export function breakTeammates(game: Game): void {
  game.participants
    .filter(({ scroller }) => !scroller)
    .forEach(({ player }) => player.interfaces.queueBreak(game.ticks));
}
