import { EGG_ITEMS, FOODS, POISON_FOODS, type EggItem, type Food, type PoisonFood } from "./items";
import { Rng } from "./rng";

// keep each role's calls from shifting the others'
const CALL_RNG_SALT = 0x43414c;
const POISON_CALL_RNG_SALT = 0x48454c;
const EGG_CALL_RNG_SALT = 0x454743;
const ATTACK_CALL_RNG_SALT = 0x415454;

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
 * A role's calls through a wave, in order from the first call. Each sequence rolls from its own seeded stream, so
 * nothing players do can change a later call. Forced calls come first, skipping back to back repeats since the call
 * always changes.
 */
export class CallSequence<T> {
  private readonly rng: Rng;
  private readonly calls: T[];
  private changes = -1;

  constructor(
    seed: number,
    private readonly options: readonly T[],
    forced: readonly T[] = [],
  ) {
    this.rng = new Rng(seed);
    this.calls = forced.filter((call, i) => call !== forced[i - 1]);
  }

  /** Returns the next call, starting from the first. */
  next(): T {
    this.changes++;
    return this.at(this.changes);
  }

  /** Returns the call the next change brings, without changing to it. */
  peek(): T {
    return this.at(this.changes + 1);
  }

  /** Returns the call after the given number of call changes. */
  at(changes: number): T {
    while (this.calls.length <= changes) {
      const current = this.calls.at(-1);
      const others = this.options.filter((option) => option !== current);
      this.calls.push(others[this.rng.nextInt(others.length)]!);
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

export function waveCalls(seed: number, forced: ForcedCalls = {}): WaveCalls {
  return {
    defender: new CallSequence(seed ^ CALL_RNG_SALT, FOODS, forced.defender),
    healer: new CallSequence(seed ^ POISON_CALL_RNG_SALT, POISON_FOODS, forced.healer),
    collector: new CallSequence(seed ^ EGG_CALL_RNG_SALT, EGG_ITEMS, forced.collector),
    attacker: new CallSequence(seed ^ ATTACK_CALL_RNG_SALT, ATTACK_STYLES, forced.attacker),
  };
}
