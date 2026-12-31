import { describe, expect, it } from "vitest";
import { Rng } from "../rng";
import { averageBurningClawSpecDamage, burningClawSpecDamage } from "./burning-claw-spec";
import { averageClawSpecDamage, clawSpecDamage } from "./claw-spec";
import { npcDefenceRoll, rollsHit } from "./rolls";
import { hitChance, specKillChance, type KillingSpec, type SpecTarget } from "./spec-odds";

const SAMPLES = 40000;

// the share of sampled specs from the sim's own rolls that kill the target, each hit answering the call
function sampledKills(
  spec: KillingSpec,
  { attackRoll, maxHit }: { attackRoll: number; maxHit: number },
  target: SpecTarget,
  level: number,
): number {
  const rng = new Rng(7);
  const defence = npcDefenceRoll(target.defence);
  const arrow = () => (rollsHit(rng, attackRoll, defence) ? rng.nextInt(maxHit + 1) : 0);
  const hits = () =>
    spec === "dragon-claws"
      ? clawSpecDamage(rng, attackRoll, defence, maxHit)
      : spec === "burning-claws"
        ? burningClawSpecDamage(rng, attackRoll, defence, maxHit).hits
        : [arrow(), arrow()];
  let kills = 0;
  for (let i = 0; i < SAMPLES; i++) {
    kills += hits().reduce((sum, hit) => sum + hit + level, 0) >= target.hitpoints ? 1 : 0;
  }
  return kills / SAMPLES;
}

describe("spec kill odds", () => {
  it("match the chance of an attack roll beating a defence roll", () => {
    for (const [attack, defence] of [
      [3, 5],
      [5, 3],
      [4, 4],
    ] as const) {
      let wins = 0;
      for (let a = 0; a <= attack; a++) {
        for (let d = 0; d <= defence; d++) {
          wins += a > d ? 1 : 0;
        }
      }
      expect(hitChance(attack, defence)).toBeCloseTo(wins / ((attack + 1) * (defence + 1)), 10);
    }
  });

  it.each([
    ["dragon-claws", 20000, 34, { hitpoints: 56, defence: 66 }],
    ["burning-claws", 19000, 28, { hitpoints: 50, defence: 54 }],
    ["burning-claws", 19000, 28, { hitpoints: 37, defence: 37 }],
    ["magic-shortbow-i", 44000, 36, { hitpoints: 58, defence: 80 }],
  ] as const)("match sampled %s specs at attacker levels 5 and 1", (spec, attackRoll, maxHit, target) => {
    const rolls = { attackRoll, maxHit };
    for (const level of [5, 1]) {
      const exact = specKillChance(spec, rolls, target, level);
      expect(Math.abs(exact - sampledKills(spec, rolls, target, level))).toBeLessThan(0.01);
    }
  });
});

describe("spec averages", () => {
  const defence = npcDefenceRoll(66);

  it.each([
    ["Slice and Dice", averageClawSpecDamage, clawSpecDamage],
    [
      "Burning barrage",
      averageBurningClawSpecDamage,
      (...args: Parameters<typeof clawSpecDamage>) => burningClawSpecDamage(...args).hits,
    ],
  ] as const)("match %s's sampled hits", (_, average, sample) => {
    const rng = new Rng(7);
    const totals = average(1, 34).map(() => 0);
    for (let i = 0; i < SAMPLES; i++) {
      sample(rng, 20000, defence, 34).forEach((damage, hit) => (totals[hit]! += damage));
    }
    average(hitChance(20000, defence), 34).forEach((damage, hit) => {
      expect(Math.abs(damage - totals[hit]! / SAMPLES)).toBeLessThan(0.75);
    });
  });
});
