import type { Game } from "../game";
import type { Food, PoisonFood } from "../items/items";
import type { Player } from "../player/player";

/** The call that a poisoned food was checked against, its place in the wave's calls, and the tick of the check. */
export interface PoisonCheck {
  readonly call: PoisonFood;
  readonly callIndex: number;
  readonly on: number;
}

/** Returns a check against the current call. */
export function checkPoison(game: Game): PoisonCheck {
  return { call: game.poisonCall, callIndex: game.callStarts.length - 1, on: game.ticks };
}

interface OldCall {
  readonly food: Food;
  readonly changedOn: number;
  readonly players: ReadonlySet<Player>;
}

/** Decides which call a defender's dropped food counts for, since a call change can reach them a tick late. */
export class FoodCalls {
  private old: OldCall | null = null;

  /** Keeps the old call for those whose turns came before the scroller's on the tick of the change. */
  change(food: Food, changedOn: number, actedFirst: readonly { readonly player: Player }[]): void {
    this.old = { food, changedOn, players: new Set(actedFirst.map(({ player }) => player)) };
  }

  /** Returns the call that food dropped by the player counts for, which is the old one until their next turn. */
  heldBy(player: Player, current: Food, tick: number): Food {
    const { old } = this;
    // drops apply before the turns, so the tick after a change still comes before the player's next turn
    return old !== null && tick === old.changedOn + 1 && old.players.has(player) ? old.food : current;
  }
}
