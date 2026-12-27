import type { HealerView } from "../../core/api";
import { deathTick, poisonEstimate, regenOn, type PoisonEstimate } from "./poison";
import type { DeathWindow } from "./reserves";

/** When the healer's foods land: the next one by `by`, then a planned one between `next` and `slack` ticks later. */
export interface FoodSpacing {
  readonly now: number;
  readonly by: number;
  readonly next: number;
  readonly slack: number;
  /** A tracker's estimate, since the health bar can be a tick off. Uses the health bar by default. */
  readonly start?: PoisonEstimate | undefined;
}

/**
 * Returns the earliest tick for the healer's next food, from the next tick to `by`, that still lets the planned food
 * kill it in the window at any point in its slack. Feeding too soon after the last food can prevent that, e.g. W10
 * Reg's 6s on 2 rather than 2(21) before its 1(33). If no tick allows it, returns the one that keeps the most of the
 * slack.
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
  // how many ticks in a row, from `next`, the planned food can land on and still kill the healer in the window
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
