import type { ForcedCalls } from "./wave/calls";
import type { HealerControl } from "./penance/healers/healer-control";
import type { AttackerLoadouts } from "./player/attacker-loadout";
import type { PidOrder } from "./player/pid";
import type { Seat } from "./player/scroll-order";

export interface GameOptions {
  readonly wave: number;
  readonly seed: number;
  /** Whether the defender wears the Imcando hammer, so they never need to pick one up. */
  readonly hammerEquipped: boolean;
  /** Whether attackers start the wave with divine super combat and divine ranging drunk. */
  readonly attackersPotted?: boolean;
  /** Whether every player hit lands for its max with the gear and levels it has. */
  readonly alwaysMaxHit?: boolean;
  /** From level 2, runners notice food 5 tiles away instead of 4. */
  readonly defenderLevel: number;
  /** Free movements to force per runner in spawn order, as letters (e.g. "ws" for west then south). */
  readonly runnerMovements: readonly string[];
  /** Forced healer choices, for tests. */
  readonly healerControl?: HealerControl;
  /** How PIDs order the players' turns, rolled by default. */
  readonly pidOrder?: PidOrder;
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
  /** Whether the defender brings the jogre bones step's items, which take inventory slots from food. */
  readonly bonesKit?: boolean;
  /** Each attacker seat's own loadout, which replaces its default. */
  readonly attackerLoadouts?: AttackerLoadouts;
  /**
   * Whether scripts see healers as their player could, rather than by their true spawn order: a healer back in render
   * distance gets the player's best guess of its id, and its health only shows from health bars the player could read.
   * Off by default, or on for the seats listed.
   */
  readonly observedHealers?: boolean | readonly Seat[];
}
