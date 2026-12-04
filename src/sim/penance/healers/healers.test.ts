import { describe, expect, it } from "vitest";
import { tile } from "../../tile";
import { firstHealer, hiddenDefender, tickUntil } from "./healer-test-game";

describe("healer spawns", () => {
  it("spawns one per check up to the cap", () => {
    const game = hiddenDefender(6);
    tickUntil(game, 60);
    expect(game.healers.list.map((healer) => healer.spawnedOn)).toEqual([10, 20, 30, 40]);
  });

  it("spawns a reserve on the check after a death", () => {
    const game = hiddenDefender(3);
    tickUntil(game, 40);
    expect(game.healers.list).toHaveLength(2);
    game.healers.list[0]!.hitpoints = 0;
    tickUntil(game, 49);
    expect(game.healers.list.filter((healer) => !healer.dying)).toHaveLength(1);
    game.tick();
    expect(game.healers.list.at(-1)!.spawnedOn).toBe(50);
    expect(game.healers.alive).toBe(2);
  });

  it("spawns a reserve on the tick a poison death lands on the check", () => {
    const game = hiddenDefender(3);
    tickUntil(game, 49);
    game.healers.list[0]!.hitpoints = 1;
    game.healers.list[0]!.eatFood(45);
    game.healers.list[0]!.hitpoints = 1;
    game.tick();
    expect(game.healers.list[0]!.diedOn).toBe(50);
    expect(game.healers.list.at(-1)!.spawnedOn).toBe(50);
  });

  it("logs each food under the call it was eaten in", () => {
    const game = hiddenDefender(3);
    tickUntil(game, 49);
    game.healers.feed(game, firstHealer(game));
    tickUntil(game, 51);
    game.healers.feed(game, firstHealer(game));
    expect(game.healers.foods).toEqual([
      { healer: 1, tick: 49, call: 0 },
      { healer: 1, tick: 51, call: 1 },
    ]);
  });

  it("uses the wave ten spawn", () => {
    const game = hiddenDefender(10);
    expect(firstHealer(game).position).toEqual(tile(36, 47));
  });
});

describe("healer poison", () => {
  it("deals five hits of each damage from 4 down", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    healer.eatFood(game.ticks);
    const hits: number[] = [];
    for (let i = 0; i < 120; i++) {
      game.tick();
      if (healer.lastHit?.tick === game.ticks) {
        hits.push(healer.lastHit.amount);
      }
    }
    expect(hits).toEqual([4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1]);
    expect(healer.poisoned).toBe(false);
  });

  it("keeps the spawn timing when poisoned within 5 ticks", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    tickUntil(game, 13);
    healer.eatFood(game.ticks);
    tickUntil(game, 15);
    expect(healer.lastHit).toMatchObject({ amount: 4, tick: 15 });
  });

  it("starts the timer over when poisoned late", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    tickUntil(game, 17);
    healer.eatFood(game.ticks);
    tickUntil(game, 21);
    expect(healer.lastHit?.tick).toBe(17);
    game.tick();
    expect(healer.lastHit).toMatchObject({ amount: 4, tick: 22 });
  });

  it("caps a killing hit at the remaining hitpoints", () => {
    const healer = firstHealer(hiddenDefender(9));
    healer.hitpoints = 1;
    healer.eatFood(10);
    expect(healer.lastHit).toMatchObject({ amount: 1, hitpoints: 0 });
  });

  it("records no hit on a healer with no hitpoints left", () => {
    const healer = firstHealer(hiddenDefender(9));
    healer.hitpoints = 1;
    healer.eatFood(10);
    healer.tickPoisonAndRegen(healer.nextPoisonOn);
    expect(healer.hits).toHaveLength(1);
  });

  it("resets the poison on another food", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    healer.eatFood(game.ticks);
    tickUntil(game, 50);
    expect(healer.poisonDamage).toBe(3);
    healer.eatFood(game.ticks);
    expect(healer.poisonDamage).toBe(4);
  });

  it("regenerates a hitpoint 101 ticks after spawning", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    healer.hitpoints = 50;
    tickUntil(game, 110);
    expect(healer.hitpoints).toBe(50);
    game.tick();
    expect(healer.hitpoints).toBe(51);
  });
});

describe("healer natural death", () => {
  // ticks until the healer dies, or for a long while if it doesn't
  function deathTick(game: ReturnType<typeof hiddenDefender>, healer: ReturnType<typeof firstHealer>): number | null {
    for (let i = 0; i < 300 && !healer.dying; i++) {
      game.tick();
    }
    return healer.diedOn;
  }

  it.each([
    { hitpoints: 5, eatenOn: 10 },
    { hitpoints: 30, eatenOn: 12 },
    { hitpoints: 50, eatenOn: 25 },
    { hitpoints: 51, eatenOn: 25 },
  ])("predicts the death of a healer at $hitpoints hitpoints", ({ hitpoints, eatenOn }) => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    healer.hitpoints = hitpoints;
    tickUntil(game, eatenOn);
    healer.eatFood(game.ticks);
    const predicted = healer.naturalDeathTick(game.ticks);
    expect(predicted).toBe(deathTick(game, healer));
  });

  it("predicts nothing for a healer that outlives its poison", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    healer.eatFood(game.ticks);
    expect(healer.naturalDeathTick(game.ticks)).toBeNull();
  });

  it("predicts the next tick for a healer food took to 0", () => {
    const game = hiddenDefender(9);
    const healer = firstHealer(game);
    tickUntil(game, 12);
    healer.hitpoints = 3;
    healer.eatFood(game.ticks);
    expect(healer.naturalDeathTick(game.ticks)).toBe(13);
    expect(deathTick(game, healer)).toBe(13);
  });
});

describe("healer game messages", () => {
  const isAllDead = (text: string) => text.startsWith("All of the Penance @mes_hl_gre@Healers</col> have been killed!");

  it("tells everyone once the wave's last healer dies, and not before", () => {
    const game = hiddenDefender(6);
    tickUntil(game, 40);
    const [first, last] = game.healers.list;
    game.healers.killed = game.healers.counts.total - 2;
    game.healers.kill(game, first!);
    expect(game.messages.some(({ text }) => isAllDead(text))).toBe(false);
    game.healers.kill(game, last!);
    const text = `All of the Penance @mes_hl_gre@Healers</col> have been killed! @mes_hl_gre@[24.0]</col>`;
    expect(game.ticks).toBe(40);
    expect(game.messages.at(-1)).toEqual({ tick: 40, text, to: null });
  });
});
