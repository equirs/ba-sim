import type { PlayerApi, TutorialOptions, TutorialSlide } from "../../core/api";
import { waveTick } from "../../core/time";

/**
 * A tutorial and when to show it, in seconds.
 *
 * @category Running steps
 */
export interface TimedTutorial extends TutorialOptions {
  readonly at: number;
  readonly slide: TutorialSlide;
}

/**
 * Returns a check for {@link eachTick} that shows each tutorial at its time, e.g. during a fight.
 *
 * @example
 * ```ts
 * const opening = { title: "Opening", body: "Stock before you move." };
 * yield* eachTick(timedTutorials(d, [{ at: 0.6, slide: opening }]), d.walkTo(tile(30, 30)));
 * ```
 *
 * @category Running steps
 */
export function timedTutorials(p: PlayerApi, tutorials: readonly TimedTutorial[]): () => void {
  return () => {
    for (const { at, slide, ...options } of tutorials) {
      if (p.tick === waveTick(at)) {
        p.showTutorial(slide, options);
      }
    }
  };
}
