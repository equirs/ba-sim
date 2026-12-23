import { describe, expect, it } from "vitest";
import type { Game } from "../game";
import { DEALT_POISON } from "../penance/hits";
import type { Healer } from "../penance/healers/healer";
import { firstHealer, hiddenDefender } from "../penance/healers/healer-test-game";
import { Runner } from "../penance/runners/runner";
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

describe("green poison on a healer", () => {
  it("hits every 5 ticks once the targeted runner dies, and a food keeps that timer", () => {
    const hits = play({ runnerDies: 17, foods: [44], until: 56 });
    expect(hits).toEqual(["0:1", "25:1", "30:1", "35:1", "40:1", "44:4", "45:4", "50:4", "55:4"]);
  });

  it("stops the 5-tick hits when a food lands before they run out", () => {
    const hits = play({ runnerDies: 17, foods: [33], until: 41 });
    expect(hits).toEqual(["0:1", "25:1", "30:1", "33:4", "35:4", "40:4"]);
  });

  it("keeps its timer when another green lands", () => {
    expect(play({ greens: [0, 17], until: 61 })).toEqual(["0:1", "17:1", "30:1", "60:1"]);
  });

  it("runs beside the food poison, which holds back its next hit by 5 ticks", () => {
    const hits = play({ greens: [0, 5, 10, 15], foods: [21], until: 40 });
    expect(hits).toEqual(["0:1", "5:1", "10:1", "15:1", "21:4", "26:4", "31:4", "35:1", "36:4"]);
  });

  it("continues on the food poison's timer once that runs out", () => {
    // the food's last hit is on 100, and the green's next one would be on 123
    const hits = play({ greens: [93], foods: [0], until: 121 });
    expect(hits.slice(-6)).toEqual(["95:1", "100:1", "105:1", "110:1", "115:1", "120:1"]);
  });
});
