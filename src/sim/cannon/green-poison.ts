import { POISON } from "../penance/hits";
import { GREEN_DAMAGE, Healer } from "../penance/healers/healer";
import type { Runner } from "../penance/runners/runner";
import type { EggTarget } from "./egg-targets";

const HITS = 4;
// only runners and healers have known rates, so fighters and rangers use the healers'
const INTERVAL = { runner: 5, other: 30 } as const;
/** How much a food holds back the green poison's next hit on a healer. */
const FOOD_DELAY = 5;

interface Poison {
  nextOn: number;
  hitsLeft: number;
}

/**
 * The green eggs' poison, on a timer apart from the poisoned food's. Losing its target or running out of food poison
 * moves a healer's green poison to the food's 5-tick timer (see {@link Healer.startGreenHits}).
 */
export class GreenPoison {
  private readonly poisoned = new Map<EggTarget, Poison>();

  has(target: EggTarget): boolean {
    return this.poisoned.has(target) || (target instanceof Healer && target.greenHits > 0);
  }

  /** Poisons the target. On a healer already poisoned by a green, this refills the hits and keeps the timer. */
  start(target: EggTarget, tick: number, runners: readonly Runner[]): void {
    if (target instanceof Healer && target.greenHits > 0) {
      target.greenHits = HITS;
      return;
    }
    const interval = intervalOf(target, runners);
    const running = target instanceof Healer ? this.poisoned.get(target) : undefined;
    this.poisoned.set(target, { nextOn: running?.nextOn ?? tick + interval, hitsLeft: HITS });
  }

  /** Deals the hits due on the tick, and returns who took them. */
  hit(tick: number, runners: readonly Runner[]): EggTarget[] {
    const hit: EggTarget[] = [];
    for (const [target, poison] of this.poisoned) {
      if (poison.nextOn !== tick) {
        continue;
      }
      target.takeHit(GREEN_DAMAGE, tick, POISON);
      hit.push(target);
      poison.nextOn += intervalOf(target, runners);
      poison.hitsLeft--;
      if (poison.hitsLeft === 0) {
        this.poisoned.delete(target);
      }
    }
    return hit;
  }

  /** Ends the runner's poison, as a crash does (unconfirmed). */
  cure(runner: Runner): void {
    this.poisoned.delete(runner);
  }

  /** Holds back the healer's next hit after it ate a food. */
  delayForFood(healer: Healer): void {
    const poison = this.poisoned.get(healer);
    if (poison !== undefined) {
      poison.nextOn += FOOD_DELAY;
    }
  }

  /** Moves the healer's green poison to its 5-tick timer, with the first hit on the tick given. */
  quicken(healer: Healer, firstOn: number): void {
    const poison = this.poisoned.get(healer);
    if (poison !== undefined && !healer.poisoned) {
      this.poisoned.delete(healer);
      healer.startGreenHits(poison.hitsLeft, firstOn);
    }
  }
}

function intervalOf(target: EggTarget, runners: readonly Runner[]): number {
  return INTERVAL[runners.some((runner) => runner === target) ? "runner" : "other"];
}
