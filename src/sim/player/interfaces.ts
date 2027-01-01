import type { Game, Participant } from "../game";
import { shownNuffsInterface } from "../items/nuffs-certificate";
import type { BreakEvent, ScrollerInterfaces } from "../wave/scroller-interfaces";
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

/** Returns whether an activity (e.g. a stall or a repair) keeps the player's queue from running on the tick. */
export function queueHeld(game: Game, { activity }: Player): boolean {
  return activity !== null && activity.finishesOn > game.ticks;
}

/** Queues a break of every player's interface, as a penance death, a shot or a hopper load does. */
export function breakInterfaces(game: Game, event: BreakEvent): void {
  game.schedule.interfaces.queueBreak(event, game.ticks);
  breakTeammates(game, event);
}

/** Closes the scroller's Nuff's certificate and PIN pad, whose place an interface their queue opens takes. */
export function replaceMainModals(game: Game): void {
  if (game.schedule.interfaces.open !== null) {
    game.participants.filter(({ scroller }) => scroller).forEach(({ player }) => player.closeMainModals());
  }
}

/** Runs a teammate's queue at the start of their turn, unless they're busy. The wave's schedule runs the scroller's. */
export function runTeammateQueue(game: Game, { player, scroller }: Participant): void {
  const { interfaces } = player;
  if (scroller || queueHeld(game, player)) {
    return;
  }
  const { open } = interfaces;
  if (interfaces.process(game.ticks) && interfaces.open !== open) {
    player.closeMainModals();
  }
}

/** Queues a break of the interfaces of the scroller's teammates, e.g. for a call change. The schedule queues the scroller's. */
export function breakTeammates(game: Game, event: BreakEvent): void {
  game.participants
    .filter(({ scroller }) => !scroller)
    .forEach(({ player }) => player.interfaces.queueBreak(event, game.ticks));
}
