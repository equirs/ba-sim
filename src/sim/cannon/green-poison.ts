import { DEALT_POISON, POISON } from "../penance/hits";
import { GREEN_DAMAGE, Healer } from "../penance/healers/healer";
import type { Runner } from "../penance/runners/runner";
import type { EggTarget } from "./egg-targets";

// the hits after the landing one
const HITS = 5;
const INTERVAL = { runner: 5, other: 30 } as const;

interface Poison {
  /** The tick of the next hit, or null while a healer's timer hasn't started. */
  nextOn: number | null;
  hitsLeft: number;
  /** Whether the timer has hit since the last egg landed. */
  hitSinceLanding: boolean;
}

/**
 * The green eggs' poison, on a timer apart from the poisoned food's. Its target's death or running out of food poison
 * moves a healer's green poison to the food's 5-tick timer (see {@link Healer.startGreenHits}).
 */
export class GreenPoison {
  private readonly poisoned = new Map<EggTarget, Poison>();

  has(target: EggTarget): boolean {
    return this.poisoned.has(target) || (target instanceof Healer && target.greenHits > 0);
  }

  /**
   * Poisons the target. Later greens refill the hits, and restart the timer only if it has hit since the last one
   * landed. A healer's timer only starts if food or an earlier green already poisoned it.
   */
  start(target: EggTarget, tick: number, runners: readonly Runner[]): void {
    if (target instanceof Healer && target.greenHits > 0) {
      target.greenHits = HITS;
      return;
    }
    const running = this.poisoned.get(target);
    let nextOn: number | null = tick + intervalOf(target, runners);
    if (target instanceof Healer && running === undefined && !target.poisoned) {
      nextOn = null;
    } else if (running !== undefined && !running.hitSinceLanding) {
      nextOn = running.nextOn ?? nextOn;
    }
    this.poisoned.set(target, { nextOn, hitsLeft: HITS, hitSinceLanding: false });
  }

  /** Deals the hits due on the tick, and returns who took them. */
  hit(tick: number, runners: readonly Runner[]): EggTarget[] {
    const hit: EggTarget[] = [];
    for (const [target, poison] of this.poisoned) {
      if (poison.nextOn !== tick) {
        continue;
      }
      // a runner killed by poison dies a tick later, unlike a healer
      target.takeHit(GREEN_DAMAGE, tick, target instanceof Healer ? POISON : DEALT_POISON);
      hit.push(target);
      poison.nextOn = tick + intervalOf(target, runners);
      poison.hitSinceLanding = true;
      poison.hitsLeft--;
      if (poison.hitsLeft === 0) {
        this.poisoned.delete(target);
      }
    }
    return hit;
  }

  /** Ends the runner's poison, as a crash does. */
  cure(runner: Runner): void {
    this.poisoned.delete(runner);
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
