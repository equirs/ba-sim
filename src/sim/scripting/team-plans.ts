import type { HealerPlan } from "./healer-plan";
import type { PenanceViews } from "./penance-views";

/**
 * What every seat's script knows from the strat the team plays, beyond what the game shows: the stalls the team expects,
 * e.g. one the healer called for or one the strat always runs, whose ends nobody needs to call (user).
 */
export class TeamPlans {
  readonly #expectedStalls = new Set<number>();
  readonly #calledMissing = new Set<number>();

  constructor(readonly healerPlan: HealerPlan | null = null) {}

  /** Notes that the stall starting on the tick is one the team expects. */
  expectStall(startsOn: number): void {
    this.#expectedStalls.add(startsOn);
  }

  /** Returns whether the team expects the stall starting on the tick. */
  expectsStall(startsOn: number): boolean {
    return this.#expectedStalls.has(startsOn);
  }

  /** Claims the call that the reserve due at the time didn't spawn. Returns false if a teammate has claimed it. */
  claimMissingCall(time: number): boolean {
    const free = !this.#calledMissing.has(time);
    this.#calledMissing.add(time);
    return free;
  }
}

/** What the seats' scripts share: the penance views built once a tick for all of them, and the team's plans. */
export interface SeatsShared {
  readonly penance: PenanceViews;
  readonly plans: TeamPlans;
}
