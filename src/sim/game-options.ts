import type { EggConversion } from "./cannon/collector-level";
import type { ForcedCalls } from "./wave/calls";
import type { HealerControl } from "./penance/healers/healer-control";
import type { AttackerLoadouts } from "./player/attacker-loadout";
import type { PidOrder } from "./player/pid";
import type { FixedChoices } from "./rolls/fixed-choices";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
  /** Whether the defender wears the Imcando hammer, so they never need to pick one up. */
  readonly hammerEquipped: boolean;
  /** Whether attackers start the wave with divine super combat and divine ranging drunk. */
  readonly attackersPotted?: boolean;
  /** Whether every player hit lands for its max with the gear and levels it has. */
  readonly alwaysMaxHit?: boolean;
  /** Adds this much damage to each hit that matches the call. 5 by default, for both attackers. */
  readonly attackerLevel?: number;
  /** Sets how much the healing vial and the healer spring heal. 5 by default. */
  readonly healerLevel?: number;
  /** From level 2, runners notice food 5 tiles away instead of 4. */
  readonly defenderLevel: number;
  /** Sets the collection bag's size and the odds that eggs survive the converter. 5 by default. */
  readonly collectorLevel?: number;
  /** Overrides the level's odds that eggs survive the converter, which apply by default. */
  readonly eggConversion?: EggConversion;
  /** Free movements to force per runner in spawn order, as letters (e.g. "ws" for west then south). */
  readonly runnerMovements: readonly string[];
  /** Forced healer choices, for tests. */
  readonly healerControl?: HealerControl;
  /** Plays the wave with these choices and fixed defaults instead of rolling from the seed, for tests. */
  readonly fixedChoices?: FixedChoices;
  /** How PIDs order the players' turns, rolled by default. */
  readonly pidOrder?: PidOrder;
  /** The index of the first penance to spawn, 0 by default. One near 65535 makes later spawns overflow. */
  readonly firstNpcIndex?: number;
  /** Whether fighters and rangers spawn, which needs an attacker to kill them for the wave to end. */
  readonly spawnCombatNpcs?: boolean;
  /** Whether runners spawn, which they do by default. */
  readonly spawnRunners?: boolean;
  /** Whether healers spawn, which they do by default. */
  readonly spawnHealers?: boolean;
  /** Calls to force per role, from the first call on. */
  readonly forcedCalls?: ForcedCalls;
  /** Whether the main started the wave within 4 ticks, which leaves tick 0 without a call. On by default. */
  readonly quickStart?: boolean;
  /** The wrong PINs each player typed before the wave, which count toward the wrong PIN stalls. 2 by default. */
  readonly pretypedWrongPins?: number;
  /** Whether the defender brings the jogre bones step's items, which take inventory slots from food. */
  readonly bonesKit?: boolean;
  /** Each attacker seat's own loadout, which replaces its default. */
  readonly attackerLoadouts?: AttackerLoadouts;
}
