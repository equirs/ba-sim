import { averageBurningClawSpecDamage, maxBurningClawSpecDamage } from "../combat/burning-claw-spec";
import { averageClawSpecDamage, maxClawSpecDamage } from "../combat/claw-spec";
import type { AttackRolls } from "../combat/rolls";
import { hitChance } from "../combat/spec-odds";
import type { HitRolls } from "./fixed-choices";

/** Returns the damage of a hit that rolls evenly from 0 to its max once it lands. */
export function fixedHit(mode: HitRolls, { attackRoll, maxHit }: AttackRolls, defenceRoll: number): number {
  switch (mode) {
    case "max":
      return maxHit;
    case "average":
      return Math.round((hitChance(attackRoll, defenceRoll) * maxHit) / 2);
    case "miss":
      return 0;
  }
}

/** Returns the damage of Slice and Dice's four hits. */
export function fixedClawSpec(mode: HitRolls, { attackRoll, maxHit }: AttackRolls, defenceRoll: number): number[] {
  switch (mode) {
    case "max":
      return maxClawSpecDamage(maxHit);
    case "average":
      return averageClawSpecDamage(hitChance(attackRoll, defenceRoll), maxHit);
    case "miss":
      return [0, 0, 0, 0];
  }
}

/** Returns the damage of Burning barrage's three hits. */
export function fixedBurningSpec(mode: HitRolls, { attackRoll, maxHit }: AttackRolls, defenceRoll: number): number[] {
  switch (mode) {
    case "max":
      return [...maxBurningClawSpecDamage(maxHit).hits];
    case "average":
      return averageBurningClawSpecDamage(hitChance(attackRoll, defenceRoll), maxHit);
    case "miss":
      return [0, 0, 0];
  }
}
