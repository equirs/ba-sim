import { describe, expect, it } from "vitest";
import type { GameOptions } from "../game-options";
import type { GroundItem } from "../items/ground-items";
import { testGame } from "../test-game";
import { tile } from "../tile";
import { NpcIndices } from "./npc-indices";
import { penanceOf } from "./penance";

const FOOD = tile(36, 32);
// the first two spawn checks
const SPAWNS = [10, 20];

/** Puts the first two runners on food they both target, and returns the ids of those that eat it. */
function eatersOfSharedFood(options: Partial<GameOptions>): number[] {
  const { game } = testGame({ spawnHealers: false, ...options });
  while (game.ticks < SPAWNS[1]!) {
    game.tick();
  }
  const food: GroundItem = { kind: "tofu", tile: FOOD, good: true };
  game.ground.add(food);
  for (const runner of game.runners.list) {
    runner.position = FOOD;
    runner.destination = FOOD;
    runner.target = food;
  }
  game.tick();
  expect(game.runners.list).toHaveLength(2);
  return game.runners.list.filter(({ speech }) => speech?.text === "Chomp, chomp.").map(({ id }) => id);
}

describe("npc indices", () => {
  it("count up from 0 by default", () => {
    const indices = new NpcIndices();
    expect([indices.next(), indices.next(), indices.next()]).toEqual([0, 1, 2]);
  });

  it("start over at a lower number after the last one", () => {
    const indices = new NpcIndices(65_534);
    expect([indices.next(), indices.next(), indices.next(), indices.next()]).toEqual([65_534, 65_535, 32_768, 32_769]);
  });

  it("go to a spawn check's runner, fighter, ranger and healer in turn", () => {
    const { game } = testGame({ spawnCombatNpcs: true });
    while (game.ticks < SPAWNS[1]!) {
      game.tick();
    }
    const { runners, healers, combat } = game;
    const inTurn = [runners, combat.fighter, combat.ranger, healers].map(({ list }) => list.map(({ index }) => index));
    expect(inTurn).toEqual([
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ]);
  });
});

/** Returns the penance of the first two spawn checks in the order they step on the next tick, e.g. "6s runner". */
function stepsInTurn(firstNpcIndex?: number): string[] {
  const { game } = testGame({ spawnCombatNpcs: true, ...(firstNpcIndex === undefined ? {} : { firstNpcIndex }) });
  while (game.ticks < SPAWNS[1]!) {
    game.tick();
  }
  for (const npc of penanceOf(game)) {
    npc.destination = tile(npc.position.x, npc.position.y - 1);
  }
  // a healer stands still until it has sprayed someone
  game.healers.list.forEach((healer) => (healer.lastSprayed = "player"));
  const logged = game.log.entries.length;
  game.tick();
  return game.log.entries
    .slice(logged)
    .filter(({ kind, group }) => kind === "move" && group.startsWith("penance-"))
    .map(({ who }) => who);
}

describe("a stack's turn order", () => {
  it("lets the earlier runner eat first", () => {
    expect(eatersOfSharedFood({})).toEqual([1]);
  });

  it("lets the later runner eat first once the indices overflow between them", () => {
    expect(eatersOfSharedFood({ firstNpcIndex: 65_535 })).toEqual([2]);
  });
});

describe("the turn order of all penance", () => {
  const FIRST_CHECK = ["6s runner", "6s fighter", "6s ranger", "6s healer"];
  const SECOND_CHECK = ["12s runner", "12s fighter", "12s ranger", "12s healer"];

  it("follows the spawn order, whatever their kind", () => {
    expect(stepsInTurn()).toEqual([...FIRST_CHECK, ...SECOND_CHECK]);
  });

  it("puts the later spawns first once the indices overflow between the checks", () => {
    expect(stepsInTurn(65_532)).toEqual([...SECOND_CHECK, ...FIRST_CHECK]);
  });
});
