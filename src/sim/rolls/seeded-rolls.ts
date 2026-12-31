import { burningClawSpecDamage, type BurningSpec } from "../combat/burning-claw-spec";
import { clawSpecDamage } from "../combat/claw-spec";
import { rollDamage, rollsHit, type AttackRolls } from "../combat/rolls";
import type { Participant } from "../game";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import { rollRoam } from "../penance/roam";
import type { Direction, Runner } from "../penance/runners/runner";
import { Rng } from "../rng";
import type { Tile } from "../tile";
import type { CalledRole, PidRoll, WaveRolls } from "./wave-rolls";

// give each group of rolls its own stream, so one can't shift another
const SALTS = {
  healer: 0x484c52,
  combat: 0x434f4d,
  attack: 0x415452,
  penanceHit: 0x504e48,
  cannon: 0x43414e,
  egg: 0x454747,
  pid: 0x504944,
  regen: 0x52474e,
} as const;
const CALL_SALTS: Readonly<Record<CalledRole, number>> = {
  defender: 0x43414c,
  healer: 0x48454c,
  collector: 0x454743,
  attacker: 0x415454,
};
const SPLASH_ODDS = 2;
// the range for each player, unconfirmed in BA
const MIN_TICKS_PER_PID = 100;
const MAX_TICKS_PER_PID = 150;

/** Rolls at the game's odds, the same way each time for a seed. */
export class SeededRolls implements WaveRolls {
  readonly #runners: Rng;
  readonly #streams: Readonly<Record<keyof typeof SALTS, Rng>>;
  readonly #calls: Readonly<Record<CalledRole, Rng>>;

  constructor(seed: number) {
    const stream = (salt: number) => new Rng(seed ^ salt);
    this.#runners = new Rng(seed);
    this.#streams = {
      healer: stream(SALTS.healer),
      combat: stream(SALTS.combat),
      attack: stream(SALTS.attack),
      penanceHit: stream(SALTS.penanceHit),
      cannon: stream(SALTS.cannon),
      egg: stream(SALTS.egg),
      pid: stream(SALTS.pid),
      regen: stream(SALTS.regen),
    };
    this.#calls = {
      defender: stream(CALL_SALTS.defender),
      healer: stream(CALL_SALTS.healer),
      collector: stream(CALL_SALTS.collector),
      attacker: stream(CALL_SALTS.attacker),
    };
  }

  /** Rolls south 4/6, west 1/6 or east 1/6. */
  runnerMove(): Direction {
    const roll = this.#runners.nextInt(6);
    if (roll < 4) {
      return "south";
    }
    return roll === 4 ? "west" : "east";
  }

  healerPlayer(seen: readonly Participant[]): Participant {
    return pick(this.#streams.healer, seen);
  }

  healerRunner(inRange: readonly Runner[]): Runner {
    return pick(this.#streams.healer, inRange);
  }

  healerRoam(spawn: Tile): Tile | null {
    return rollRoam(this.#streams.healer, spawn);
  }

  narniaTile(far: readonly Tile[]): Tile {
    return pick(this.#streams.healer, far);
  }

  healerSide(sides: readonly Tile[]): Tile {
    return pick(this.#streams.healer, sides);
  }

  combatPlayer(seen: readonly Participant[]): Participant {
    return pick(this.#streams.combat, seen);
  }

  combatRoam({ spawnTile }: CombatNpc): Tile | null {
    return rollRoam(this.#streams.combat, spawnTile);
  }

  combatSide(sides: readonly Tile[]): Tile {
    return pick(this.#streams.combat, sides);
  }

  playerHit(rolls: AttackRolls, defenceRoll: number): number {
    return hit(this.#streams.attack, rolls, defenceRoll);
  }

  clawSpec({ attackRoll, maxHit }: AttackRolls, defenceRoll: number): readonly number[] {
    return clawSpecDamage(this.#streams.attack, attackRoll, defenceRoll, maxHit);
  }

  burningSpec({ attackRoll, maxHit }: AttackRolls, defenceRoll: number): BurningSpec {
    return burningClawSpecDamage(this.#streams.attack, attackRoll, defenceRoll, maxHit);
  }

  burns(chance: number): boolean {
    return this.#streams.attack.next() < chance;
  }

  penanceHit(rolls: AttackRolls, defenceRoll: number): number {
    return hit(this.#streams.penanceHit, rolls, defenceRoll);
  }

  splash(): boolean {
    return this.#streams.cannon.nextInt(SPLASH_ODDS) === 0;
  }

  eggSurvives(percent: number): boolean {
    return this.#streams.cannon.nextInt(100) < percent;
  }

  eggDrop<T>(shapes: readonly T[]): T {
    return pick(this.#streams.egg, shapes);
  }

  pid(first: boolean): PidRoll {
    const { pid } = this.#streams;
    const ticks = first
      ? 1 + pid.nextInt(MAX_TICKS_PER_PID)
      : MIN_TICKS_PER_PID + pid.nextInt(MAX_TICKS_PER_PID - MIN_TICKS_PER_PID + 1);
    return { pid: pid.next(), ticks };
  }

  call<T>(role: CalledRole, options: readonly T[]): T {
    return pick(this.#calls[role], options);
  }

  regenStart(interval: number): number {
    return 1 + this.#streams.regen.nextInt(interval);
  }
}

function pick<T>(rng: Rng, from: readonly T[]): T {
  return from[rng.nextInt(from.length)]!;
}

function hit(rng: Rng, { attackRoll, maxHit }: AttackRolls, defenceRoll: number): number {
  return rollsHit(rng, attackRoll, defenceRoll) ? rollDamage(rng, maxHit) : 0;
}
