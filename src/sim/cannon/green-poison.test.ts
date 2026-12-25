import { describe, expect, it } from "vitest";
import type { Game } from "../game";
import { DEALT_POISON } from "../penance/hits";
import type { Healer } from "../penance/healers/healer";
import { firstHealer, hiddenDefender } from "../penance/healers/healer-test-game";
import { Runner } from "../penance/runners/runner";
import { testGame } from "../test-game";
import { tile } from "../tile";

const HEALER_TILE = tile(47, 39);

interface Events {
  /** Ticks after the first green egg lands, like the ones below. */
  readonly greens?: readonly number[];
  readonly foods?: readonly number[];
  /** When the runner the healer targets dies, standing still. */
  readonly runnerDies?: number;
  readonly until: number;
}

function land(game: Game, healer: Healer): void {
  healer.takeHit(1, game.ticks, DEALT_POISON);
  game.cannon.greenPoison.start(healer, game.ticks, game.runners.list);
}

function targetRunner(game: Game, healer: Healer): Runner {
  const runner = new Runner(99, tile(45, 35), 5);
  game.runners.add(runner);
  healer.target = { kind: "runner", runner };
  return runner;
}

/** Plays the events on a healer held in place, and returns its hits as "ticks:amount". */
function play({ greens = [0], foods = [], runnerDies, until }: Events): string[] {
  const game = hiddenDefender(9);
  const healer = firstHealer(game);
  for (let i = 0; i < 10; i++) {
    game.tick();
  }
  const runner = runnerDies === undefined ? null : targetRunner(game, healer);
  const start = game.ticks;
  for (let at = 0; at <= until; at++) {
    if (runner !== null && at + 1 === runnerDies) {
      runner.dying = true;
      runner.ticksStandingStill = 10;
    }
    if (greens.includes(at)) {
      land(game, healer);
    }
    if (foods.includes(at)) {
      game.healers.feed(game, healer);
    }
    healer.position = HEALER_TILE;
    game.tick();
  }
  return healer.hits.filter((hit) => hit.tick - start <= until).map((hit) => `${hit.tick - start}:${hit.amount}`);
}

describe("green poison on a runner", () => {
  /** Poisons a runner on its way to food, which can vanish 7 ticks later, and returns the ticks of its hits. */
  function playRunner(foodVanishes: boolean): number[] {
    const { game } = testGame({ spawnHealers: false });
    game.defender.position = tile(30, 44);
    const food = { kind: "tofu", tile: tile(36, 20), good: true } as const;
    game.ground.add(food);
    const runner = new Runner(99, tile(36, 38), 5);
    runner.target = food;
    runner.destination = food.tile;
    game.runners.add(runner);
    const start = game.ticks;
    game.cannon.greenPoison.start(runner, start, game.runners.list);
    for (let at = 0; at < 14; at++) {
      if (foodVanishes && at === 7) {
        game.ground.remove(food);
      }
      game.tick();
    }
    return runner.hits.map((hit) => hit.tick - start);
  }

  it("hits every 5 ticks while the runner keeps its food target", () => {
    expect(playRunner(false)).toEqual([5, 10]);
  });

  it.each([
    { name: "keeps its timer for a green that lands before the first timed hit", second: 2, hits: [5, 10, 15] },
    { name: "restarts its timer for a green after a timed hit", second: 7, hits: [5, 12, 17] },
  ])("$name", ({ second, hits }) => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const runner = new Runner(99, tile(36, 38), 9);
    game.runners.add(runner);
    const start = game.ticks;
    for (let at = 0; at < 17; at++) {
      if (at === 0 || at === second) {
        game.cannon.greenPoison.start(runner, game.ticks, game.runners.list);
      }
      game.tick();
    }
    expect(runner.hits.map((hit) => hit.tick - start)).toEqual(hits);
  });

  it("ends when the runner crashes", () => {
    expect(playRunner(true)).toEqual([5]);
  });

  it.each([true, false])("still hits the tick after the runner eats, then ends (good food: %s)", (good) => {
    const { game } = testGame({ spawnHealers: false });
    const food = { kind: "tofu", tile: tile(36, 34), good } as const;
    game.ground.add(food);
    const runner = new Runner(99, tile(36, 38), 5);
    runner.target = food;
    runner.destination = food.tile;
    game.runners.add(runner);
    const start = game.ticks;
    // the runner eats on 5
    for (let at = 0; at < 20; at++) {
      if (at === 1) {
        game.cannon.greenPoison.start(runner, game.ticks, game.runners.list);
      }
      game.tick();
    }
    expect(runner.hits.map((hit) => hit.tick - start)).toEqual([6]);
  });
});

describe("green poison on a healer", () => {
  it("hits every 5 ticks once the targeted runner dies, and a food keeps that timer", () => {
    const hits = play({ runnerDies: 17, foods: [44], until: 56 });
    expect(hits).toEqual(["0:1", "25:1", "30:1", "35:1", "40:1", "44:4", "45:4", "50:4", "55:4"]);
  });

  it("stops the 5-tick hits when a food lands before they run out", () => {
    const hits = play({ runnerDies: 17, foods: [33], until: 41 });
    expect(hits).toEqual(["0:1", "25:1", "30:1", "33:4", "35:4", "40:4"]);
  });

  it("only starts the timer of a clean healer with the second green", () => {
    expect(play({ until: 61 })).toEqual(["0:1"]);
    expect(play({ greens: [0, 17], until: 80 })).toEqual(["0:1", "17:1", "47:1", "77:1"]);
  });

  it("keeps its timer for a green that lands before the first timed hit, and restarts it for a later one", () => {
    expect(play({ greens: [0, 17, 30], until: 50 })).toEqual(["0:1", "17:1", "30:1", "47:1"]);
    expect(play({ greens: [0, 17, 50], until: 85 })).toEqual(["0:1", "17:1", "47:1", "50:1", "80:1"]);
  });

  it("runs beside the food poison", () => {
    const hits = play({ greens: [0, 5, 10, 15], foods: [21], until: 40 });
    expect(hits).toEqual(["0:1", "5:1", "10:1", "15:1", "21:4", "26:4", "31:4", "35:1", "36:4"]);
  });

  it("continues on the food poison's timer once that runs out", () => {
    // the food's last hit is on 100, and the green's next one would be on 123
    const hits = play({ greens: [93], foods: [0], until: 121 });
    expect(hits.slice(-6)).toEqual(["95:1", "100:1", "105:1", "110:1", "115:1", "120:1"]);
  });
});
