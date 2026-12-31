import { EGG_ITEMS, FOODS, POISON_FOODS, type EggItem, type Food, type PoisonFood } from "../items/items";
import type { WaveRolls } from "../rolls/wave-rolls";

/** The styles an attacker can be called, each answered by a melee stance or its arrows. */
export const ATTACK_STYLES = ["accurate", "aggressive", "defensive", "controlled"] as const;
export type AttackStyle = (typeof ATTACK_STYLES)[number];

/** The calls each role hears, in order from the first call. */
export interface ForcedCalls {
  readonly attacker?: readonly AttackStyle[];
  readonly collector?: readonly EggItem[];
  readonly defender?: readonly Food[];
  readonly healer?: readonly PoisonFood[];
}

/**
 * A role's calls through a wave, in order from the first call. Forced calls come first, skipping back to back repeats
 * since the call always changes.
 */
export class CallSequence<T> {
  private readonly calls: T[];
  private changes = -1;

  constructor(
    private readonly options: readonly T[],
    private readonly roll: (others: readonly T[]) => T,
    forced: readonly T[] = [],
  ) {
    this.calls = forced.filter((call, i) => call !== forced[i - 1]);
  }

  /** Returns the next call, starting from the first. */
  next(): T {
    this.changes++;
    return this.at(this.changes);
  }

  /** Returns the call after the given number of call changes. */
  at(changes: number): T {
    while (this.calls.length <= changes) {
      const current = this.calls.at(-1);
      const others = this.options.filter((option) => option !== current);
      this.calls.push(this.roll(others));
    }
    return this.calls[changes]!;
  }
}

/** The calls of each role the sim plays calls for. */
export interface WaveCalls {
  readonly defender: CallSequence<Food>;
  readonly healer: CallSequence<PoisonFood>;
  readonly collector: CallSequence<EggItem>;
  readonly attacker: CallSequence<AttackStyle>;
}

export function waveCalls(rolls: WaveRolls, forced: ForcedCalls = {}): WaveCalls {
  return {
    defender: new CallSequence(FOODS, (others) => rolls.call("defender", others), forced.defender),
    healer: new CallSequence(POISON_FOODS, (others) => rolls.call("healer", others), forced.healer),
    collector: new CallSequence(EGG_ITEMS, (others) => rolls.call("collector", others), forced.collector),
    attacker: new CallSequence(ATTACK_STYLES, (others) => rolls.call("attacker", others), forced.attacker),
  };
}
