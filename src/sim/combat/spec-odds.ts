import type { AttackRolls } from "./rolls";
import { npcDefenceRoll } from "./rolls";

/** The weapons whose spec can kill a fighter or ranger outright. */
export type KillingSpec = "dragon-claws" | "burning-claws" | "magic-shortbow-i";

/** A fighter or ranger's hitpoints and defence level. */
export interface SpecTarget {
  readonly hitpoints: number;
  readonly defence: number;
}

// how many hits get the attacker's level bonus
const SPEC_HITS: Readonly<Record<KillingSpec, number>> = {
  "dragon-claws": 4,
  "burning-claws": 3,
  "magic-shortbow-i": 2,
};

/**
 * Returns the exact chance the spec kills the target on its own, from the spec rolls in claw-spec.ts,
 * burning-claw-spec.ts and the magic shortbow's two snapshot arrows. Every hit matches the call, so it
 * deals the attacker's level more.
 */
export function specKillChance(spec: KillingSpec, rolls: AttackRolls, target: SpecTarget, level: number): number {
  const p = hitChance(rolls.attackRoll, npcDefenceRoll(target.defence));
  const odds = { "dragon-claws": dragonClaws, "burning-claws": burningClaws, "magic-shortbow-i": snapshot }[spec];
  return odds(p, rolls.maxHit, target.hitpoints - SPEC_HITS[spec] * level);
}

/** Returns the chance an attack roll beats the defence roll, each rolled from 0 to its value. */
export function hitChance(attack: number, defence: number): number {
  return attack > defence ? 1 - (defence + 2) / (2 * (attack + 1)) : attack / (2 * (defence + 1));
}

// Slice and Dice: the first of four swings to land sets the split; four misses deal 2 two times in three
function dragonClaws(p: number, max: number, needed: number): number {
  const f = Math.floor;
  const landed = [
    uniformKill(f(max / 2), max - 1, (h) => h + f(h / 2) + 2 * f(f(h / 2) / 2) + 1, needed),
    uniformKill(f((max * 3) / 8), f((max * 7) / 8), (h) => h + 2 * f(h / 2) + 1, needed),
    uniformKill(f(max / 4), f((max * 3) / 4), (h) => 2 * h + 1, needed),
    uniformKill(f(max / 4), f((max * 5) / 4), (h) => h, needed),
  ];
  const missed = (2 >= needed ? 2 / 3 : 0) + (0 >= needed ? 1 / 3 : 0);
  return firstLanding(p, landed) + (1 - p) ** 4 * missed;
}

// Burning barrage: the first of three swings to land sets the total's range and split; three misses deal 0 to 2
function burningClaws(p: number, max: number, needed: number): number {
  const f = Math.floor;
  const landed = [
    uniformKill(f((max * 3) / 4), f((max * 7) / 4), (t) => 2 * f(t / 4) + f(t / 2), needed),
    uniformKill(f(max / 2), f((max * 3) / 2), (t) => 2 * Math.max(f(t / 2) - 1, 0) + 2, needed),
    uniformKill(f(max / 4), f((max * 5) / 4), (t) => 2 + Math.max(t - 2, 0), needed),
  ];
  const missed = [0, 1, 1, 2, 2].filter((damage) => damage >= needed).length / 5;
  return firstLanding(p, landed) + (1 - p) ** 3 * missed;
}

// two arrows that each land for 0 to the max hit
function snapshot(p: number, max: number, needed: number): number {
  const arrow = (damage: number) => (damage === 0 ? 1 - p : 0) + p / (max + 1);
  let kill = 0;
  for (let first = 0; first <= max; first++) {
    for (let second = Math.max(needed - first, 0); second <= max; second++) {
      kill += arrow(first) * arrow(second);
    }
  }
  return kill;
}

// the chance of each swing landing first, times its chance to kill
function firstLanding(p: number, kills: readonly number[]): number {
  return kills.reduce((sum, kill, i) => sum + p * (1 - p) ** i * kill, 0);
}

// the chance a total rolled evenly from min to max deals the damage needed
function uniformKill(min: number, max: number, damage: (total: number) => number, needed: number): number {
  let kills = 0;
  for (let total = min; total <= max; total++) {
    kills += damage(total) >= needed ? 1 : 0;
  }
  return kills / (max - min + 1);
}

/**
 * Returns the average damage of each of a spec's hits. Takes the chance for a swing to land, the hits by which swing
 * lands first, and the average hits when they all miss.
 */
export function averageHits(
  chance: number,
  landed: readonly (readonly number[])[],
  missed: readonly number[],
): number[] {
  return missed.map((miss, hit) => {
    const onLanding = landed.reduce((sum, hits, swing) => sum + chance * (1 - chance) ** swing * hits[hit]!, 0);
    return Math.round(onLanding + (1 - chance) ** landed.length * miss);
  });
}
