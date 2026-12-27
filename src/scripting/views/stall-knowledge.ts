import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import { stallTicks, type StallName } from "../../sim/wave/stalls";
import { typedTime, waveTick } from "../../ba-sim/core/time";
import type { TeamPlans } from "../run/team-plans";

/** A time as players type it, e.g. "66" or "62.4". */
export const TYPED_TIME = /^\d+(\.\d)?$/;

/**
 * What a player knows of the scroller's stall. The scroller knows its own, and so does a player who saw it start, since
 * each stall's length is known, or one the team expects. Others learn its end only from the scroller's call of it in
 * friends chat. The call timer keeps its 30 second rhythm through stalls, while the call itself waits for the stall to
 * end.
 */
export class StallKnowledge {
  readonly #game: Game;
  readonly #viewer: Player | null;
  readonly #plans: TeamPlans | null;
  // the start of each stall chain, and whether the viewer saw it start
  readonly #seenStarts = new Map<number, boolean>();

  constructor(game: Game, viewer: Player | null, plans: TeamPlans | null = null) {
    this.#game = game;
    this.#viewer = viewer;
    this.#plans = plans;
  }

  /** Notes whether the player sees the current stall start. The game calls it once a tick, before the scripts read. */
  observe(): void {
    const { schedule, ticks } = this.#game;
    const scroller = scrollerOf(this.#game);
    if (!schedule.isStalled(ticks) || this.#seenStarts.has(schedule.stallStartedOn)) {
      return;
    }
    const sees =
      this.#viewer === null || scroller === null || inRenderDistance(this.#viewer.position, scroller.position);
    this.#seenStarts.set(schedule.stallStartedOn, sees);
  }

  /** Returns the first tick after the stall as the player knows it, or null with no stall known. */
  get endsOn(): number | null {
    const { schedule, scrollerStall } = this.#game;
    if (scrollerStall === null) {
      return null;
    }
    const start = schedule.stallStartedOn;
    if (this.#exact || this.#seenStarts.get(start) === true || (this.#plans?.expectsStall(start) ?? false)) {
      return schedule.stallEndsOn;
    }
    const called = calledEnd(this.#game, start);
    return called === null ? null : waveTick(called);
  }

  /** Returns the tick of the next call change as the player knows it: the timer's, or a known stall's end over it. */
  get nextCallChange(): number {
    const { schedule, ticks } = this.#game;
    if (this.#exact) {
      return schedule.nextCallChange(ticks);
    }
    // the stall holds the first change on or after its start until it ends
    const end = this.endsOn;
    const held = schedule.timerCallChange(schedule.stallStartedOn - 1);
    return end !== null && end > ticks && held < end ? end : schedule.timerCallChange(ticks);
  }

  get #exact(): boolean {
    const scroller = scrollerOf(this.#game);
    return this.#viewer === null || scroller === null || scroller === this.#viewer;
  }
}

/**
 * Returns the end time to type with the scroller's stall click, for a stall that will hold a call change, which the
 * team needs to know exactly. The stall starts on the tick the click applies, a tick after the script sends it.
 */
export function stallEndCall(game: Game, scroller: Player, name: StallName): string | null {
  const end = predictedStallEnd(game, scroller, name);
  return game.schedule.timerCallChange(game.ticks) < end ? typedTime(end) : null;
}

/** Returns the first tick after the stall that a click sent now starts, as the clicking player can tell. */
export function predictedStallEnd(game: Game, player: Player, name: StallName): number {
  const start = game.ticks + 1;
  return Math.max(start + stallTicks(name, player.stepsThisTick.length > 0), game.schedule.stallEndsOn);
}

/** Returns the scroller, or null for a team without one. */
export function scrollerOf(game: Game): Player | null {
  return game.participants.find(({ scroller }) => scroller)?.player ?? null;
}

// the latest time in seconds the scroller typed in friends chat since the tick, or null
function calledEnd(game: Game, since: number, scroller = scrollerOf(game)): number | null {
  const typed = game.messages.filter(
    ({ from, channel, tick, text }) =>
      from === scroller && channel === "friends" && tick >= since && TYPED_TIME.test(text),
  );
  const last = typed.at(-1);
  return last === undefined ? null : Number(last.text);
}
