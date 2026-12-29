import type { Game } from "../game";
import { STALLS } from "../wave/stalls";
import type { Player } from "./player";
import { scrolls } from "./scroll-order";

/**
 * Returns whether the player's activity keeps them in place on the tick, now or later. A stall that keeps their
 * destination lets them walk until something it holds comes due, then again from the last tick that they're frozen.
 */
export function standsStill(game: Game, player: Player, tick: number): boolean {
  const { activity } = player;
  if (activity === null || tick > activity.finishesOn) {
    return false;
  }
  const stall = activity.kind === "stall" ? STALLS[activity.stall] : undefined;
  if (activity.kind !== "stall" || stall?.keepsDestination !== true) {
    return true;
  }
  if (tick === activity.finishesOn) {
    return stall.reopensPinPad === true;
  }
  return eventDue(game, player, activity.startedOn, tick);
}

// whether a hit or poisoning came due since the stall started, or a call change for the scroller
function eventDue(game: Game, player: Player, startedOn: number, tick: number): boolean {
  return player.health.holdsHit(startedOn, tick) || (scrolls(game, player) && game.schedule.holdsCallChange(tick));
}
