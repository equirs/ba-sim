import type { Game } from "../game";
import type { PendingPlayerHit } from "../health/player-health";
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

/** Breaks every player's interface, as a penance death, a shot or a hopper load does. */
export function breakInterfaces(game: Game): void {
  game.schedule.breakInterface(game.ticks);
  teammates(game).forEach(breakTeammate);
}

/** Breaks the interfaces of a player whose hits landed. A locator orb's splat only closes them through its click. */
export function breakForHits(game: Game, player: Player, landed: readonly PendingPlayerHit[]): void {
  const scroller = scrolls(game, player);
  const shots = landed.flatMap(({ rangedFiredOn }) => rangedFiredOn ?? []);
  if (shots.length > 0) {
    const firedOn = Math.max(...shots);
    if (scroller) {
      game.schedule.landShot(game.ticks, firedOn);
    } else {
      landShotOnTeammate(player, firedOn);
    }
  } else if (landed.some(({ fromOrb }) => fromOrb !== true)) {
    if (scroller) {
      game.schedule.breakInterface(game.ticks);
    } else {
      breakTeammate(player);
    }
  }
}

/** Closes the scroller's Nuff's certificate and PIN pad, whose place an interface their queue opens takes. */
export function replaceMainModals(game: Game): void {
  if (game.schedule.interfaces.open !== null) {
    game.participants.filter(({ scroller }) => scroller).forEach(({ player }) => player.closeMainModals());
  }
}

/** Ends the tick for the interfaces of the scroller's teammates, which follow the scroller's rules but hold nothing. */
export function endTeammatesTick(game: Game, callChange: boolean): void {
  for (const player of teammates(game)) {
    const { activity, interfaces } = player;
    if (activity !== null) {
      continue;
    }
    if (player.health.shotInFlight(game.ticks) || (callChange && interfaces.open !== null)) {
      interfaces.clear();
    }
    if (interfaces.open === null && interfaces.process()) {
      player.closeMainModals();
    }
  }
}

function teammates(game: Game): Player[] {
  return game.participants.filter(({ scroller }) => !scroller).map(({ player }) => player);
}

function breakTeammate({ activity, interfaces }: Player): void {
  if (activity === null) {
    interfaces.breakOpen();
  } else {
    interfaces.breakQueued(false);
  }
}

function landShotOnTeammate({ activity, interfaces }: Player, firedOn: number): void {
  if (activity === null) {
    interfaces.close();
  } else {
    interfaces.clearQueuedThrough(firedOn);
  }
}
