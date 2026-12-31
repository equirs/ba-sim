import type { BurningSpec } from "../combat/burning-claw-spec";
import type { AttackRolls } from "../combat/rolls";
import type { Participant } from "../game";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Healer } from "../penance/healers/healer";
import type { Direction, Runner } from "../penance/runners/runner";
import type { Tile } from "../tile";

/** The roles that hear calls. */
export type CalledRole = "attacker" | "collector" | "defender" | "healer";

/** A player's rolled place in the turn order, where the lowest acts first, and how many ticks it lasts. */
export interface PidRoll {
  readonly pid: number;
  readonly ticks: number;
}

/** Every random choice in a wave. A call can use up a roll, so only make one when the game would roll. */
export interface WaveRolls {
  /** Rolls a runner's next free movement. */
  runnerMove(runner: Runner): Direction;

  /** Picks a healer's target from the players it sees, at least one. */
  healerPlayer(seen: readonly Participant[], healer: Healer): Participant;
  /** Picks a healer's target from the runners in its range, at least one. */
  healerRunner(inRange: readonly Runner[], healer: Healer): Runner;
  /** Rolls whether an idle healer roams this tick. Returns its new destination, or null to keep the current one. */
  healerRoam(spawn: Tile, healer: Healer): Tile | null;
  /** Picks the far tile a healer forced to go narnia walks to. */
  narniaTile(far: readonly Tile[], healer: Healer): Tile;
  /** Picks the side a healer steps to from its target's own tile. */
  healerSide(sides: readonly Tile[], healer: Healer): Tile;

  /** Picks a fighter's or ranger's target from the players it sees, at least one. */
  combatPlayer(seen: readonly Participant[], npc: CombatNpc): Participant;
  /** Rolls whether an idle fighter or ranger roams this tick, like a healer. */
  combatRoam(npc: CombatNpc): Tile | null;
  /** Picks the side a fighter or ranger steps to from its target's own tile. */
  combatSide(sides: readonly Tile[], npc: CombatNpc): Tile;

  /** Rolls the damage of a player's hit, 0 on a miss. */
  playerHit(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): number;
  /** Rolls the damage of Slice and Dice's four hits. */
  clawSpec(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): readonly number[];
  /** Rolls Burning barrage's three hits. */
  burningSpec(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): BurningSpec;
  /** Rolls whether a hit burns, from its chance between 0 and 1. */
  burns(chance: number): boolean;
  /** Rolls the damage of a fighter's or ranger's hit on a player, 0 on a miss. */
  penanceHit(rolls: AttackRolls, defenceRoll: number): number;

  /** Rolls whether a red egg's splash hurts the next penance near its target. */
  splash(): boolean;
  /** Rolls whether an egg survives the converter. */
  eggSurvives(percent: number): boolean;
  /** Picks the shape a dead penance's eggs land in. */
  eggDrop<T>(shapes: readonly T[]): T;

  /** Rolls a player's PID. A first PID started before the wave, so it can expire at any point. */
  pid(first: boolean): PidRoll;
  /** Picks a role's next call from the ones it can change to. */
  call<T>(role: CalledRole, options: readonly T[]): T;
  /** Rolls the ticks until a player's first regeneration, up to the interval. */
  regenStart(interval: number): number;
}
