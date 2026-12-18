import type { HealerView } from "../../core/api";
import { deathTick, poisonEstimate, regenOn, type PoisonEstimate } from "./poison";
import type { DeathWindow } from "./reserves";

/** When the healer's foods land: the one to place, by `by`, and a planned one after it, from `next` for `slack` ticks. */
export interface FoodSpacing {
  readonly now: number;
  readonly by: number;
  readonly next: number;
  readonly slack: number;
  /** A tracker's estimate, since the health bar can be a tick off. The health bar's by default. */
  readonly start?: PoisonEstimate | undefined;
}

/**
 * Returns the earliest tick, from the next tick to `by`, to land the healer's next food on so that a planned food after
 * it, landing anywhere in its slack, still kills the healer in the window. A food soon after the last one can rule the
 * planned one out, e.g. W10 Reg's 6s on 2 rather than 2(21) before its 1(33) (user). With no such tick, returns the one
 * that leaves the planned food the most of its slack.
 *
 * @example
 * ```ts
 * // the 6s dies after the 36.0 check and by the 48.0 one, with its third food at 33.0 or up to 3.0s later
 * const six = d.game.healer(1);
 * const spacing = { now: d.game.tick, by: d.game.tick + 15, next: 55, slack: 5 };
 * const tick = six === undefined ? null : spacedFoodTick(six, { after: 60, by: 80 }, spacing);
 * ```
 */
export function spacedFoodTick(healer: HealerView, window: DeathWindow, spacing: FoodSpacing): number {
  const { now, by, next, slack, start = poisonEstimate(healer) } = spacing;
  const regen = (tick: number) => regenOn(healer, tick);
  const inWindow = (death: number) => death > window.after && death <= window.by;
  // how many of the planned food's ticks, in a row from `next`, still kill the healer in the window
  const covered = (tick: number) => {
    let ticks = 0;
    while (ticks <= slack && inWindow(deathTick(start, now, regen, [tick, Math.max(next + ticks, tick + 1)]))) {
      ticks++;
    }
    return ticks;
  };
  let best = { tick: now + 1, covered: -1 };
  for (let tick = now + 1; tick <= by && best.covered <= slack; tick++) {
    const ticks = covered(tick);
    if (ticks > best.covered) {
      best = { tick, covered: ticks };
    }
  }
  return best.tick;
}
