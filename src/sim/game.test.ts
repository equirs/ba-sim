import { describe, expect, it } from "vitest";
import { HAMMER_SPAWN, WAVES_ONE_TO_NINE } from "./arena-layout";
import type { GameOptions } from "./game-options";
import { findPath } from "./player/pathing";
import { testGame } from "./test-game";
import { tile } from "./tile";

function tickTo(game: ReturnType<typeof testGame>["game"], tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

describe("Game", () => {
  it("starts the defender on their spawn tile holding the horn", () => {
    const { game } = testGame();
    expect(game.defender.position).toEqual(tile(33, 16));
    expect(game.defender.inventory.slots[0]).toBe("horn");
  });

  it("starts the wave 10 defender at (28, 16), as in game logs", () => {
    expect(testGame({ wave: 10 }).game.defender.position).toEqual(tile(28, 16));
  });

  it("applies a queued walk on the next tick", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 20) });
    expect(game.defender.position).toEqual(tile(33, 16));
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 18));
  });

  it("toggles running on the next tick", () => {
    const { game, input } = testGame();
    input.push({ type: "toggle-run" });
    game.tick();
    expect(game.defender.running).toBe(false);
  });

  it("walks a ctrl-click with run on, and keeps run on", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 20), ctrl: true });
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 17));
    expect(game.defender.running).toBe(true);
  });

  it("runs a ctrl-click with run off", () => {
    const { game, input } = testGame();
    input.push({ type: "toggle-run" });
    input.push({ type: "walk", target: tile(33, 20), ctrl: true });
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 18));
  });

  it("runs a ctrl-clicked walk on once the run toggle turns on", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 26), ctrl: true });
    game.tick();
    input.push({ type: "toggle-run" });
    game.tick();
    input.push({ type: "toggle-run" });
    const from = game.defender.position;
    game.tick();
    expect(game.defender.position.y - from.y).toBe(2);
  });

  it("goes back to the run setting on the next click without ctrl", () => {
    const { game, input } = testGame();
    input.push({ type: "walk", target: tile(33, 26), ctrl: true });
    game.tick();
    input.push({ type: "walk", target: tile(33, 26) });
    game.tick();
    expect(game.defender.position).toEqual(tile(33, 19));
  });

  it("walks to a target ctrl-clicked with run on", () => {
    const { game, input } = testGame();
    input.push({ type: "interact", target: { kind: "dispenser" }, ctrl: true });
    game.tick();
    expect(game.defender.stepsThisTick).toHaveLength(1);
  });

  it("can reach the tile north of the east trap", () => {
    const { game } = testGame();
    expect(findPath(game.map, game.defender.position, tile(45, 35)).at(-1)).toEqual(tile(45, 35));
  });

  it("changes the call to another food every 50 ticks", () => {
    const { game } = testGame();
    const first = game.call;
    tickTo(game, 50);
    expect(game.call).toBe(first);
    game.tick();
    expect(game.call).not.toBe(first);
  });

  it("respawns taken logs on the next spawn tick", () => {
    const { game } = testGame();
    const spawn = WAVES_ONE_TO_NINE.logSpawns[0];
    game.ground.takeOldest(spawn, "logs");
    tickTo(game, 9);
    expect(game.ground.at(spawn)).toEqual([]);
    game.tick();
    expect(game.ground.at(spawn).map((item) => item.kind)).toEqual(["logs"]);
  });

  it("spawns wave 10's logs a tile east of the waves 1-9 spawns", () => {
    const { game } = testGame({ wave: 10 });
    for (const spawn of [tile(29, 47), tile(30, 46)]) {
      expect(game.ground.at(spawn).map((item) => item.kind)).toEqual(["logs"]);
    }
  });

  it("puts a hammer on the floor even when one is equipped", () => {
    expect(
      testGame()
        .game.ground.at(HAMMER_SPAWN)
        .map((item) => item.kind),
    ).toEqual(["hammer"]);
  });
});

describe("spawn options", () => {
  const playTo = (options: Partial<GameOptions>, ticks: number) => {
    const { game } = testGame({ wave: 5, ...options });
    while (game.ticks < ticks) {
      game.tick();
    }
    return game;
  };

  it("spawns both types by default", () => {
    const game = playTo({}, 12);
    expect(game.runners.list.length).toBeGreaterThan(0);
    expect(game.healers.list.length).toBeGreaterThan(0);
    expect(game.waveEndTick).toBeNull();
  });

  it("spawns no runners when they're off, and leaves healers to end the wave", () => {
    const game = playTo({ spawnRunners: false }, 40);
    expect(game.runners.list).toEqual([]);
    expect(game.runners.allDeadTick).toBe(0);
    expect(game.runners.left).toBe(0);
    expect(game.healers.list.length).toBeGreaterThan(0);
    expect(game.waveEndTick).toBeNull();
  });

  it("ends the wave on a spawn check, not when the last penance dies", () => {
    const options = { spawnRunners: false, spawnHealers: false };
    expect(playTo(options, 9).waveEndTick).toBeNull();
    expect(playTo(options, 10).waveEndTick).toBe(10);
  });

  it("spawns no healers when they're off, and leaves runners to end the wave", () => {
    const game = playTo({ spawnHealers: false }, 40);
    expect(game.healers.list).toEqual([]);
    expect(game.healers.allDeadTick).toBe(0);
    expect(game.runners.list.length).toBeGreaterThan(0);
    expect(game.waveEndTick).toBeNull();
  });
});

describe("calls", () => {
  // returns each role's call on every tick of the first minute
  function callsByTick(options: Partial<GameOptions>): string[] {
    const { game } = testGame({ wave: 5, ...options });
    const calls: string[] = [];
    for (let tick = 0; tick < 100; tick++) {
      game.tick();
      calls.push(`${game.call} ${game.poisonCall} ${game.eggCall}`);
    }
    return calls;
  }

  it("rolls the same calls whatever the runners do", () => {
    expect(callsByTick({ spawnRunners: false })).toEqual(callsByTick({}));
  });

  it("plays forced calls from the first call on", () => {
    const { game } = testGame({ forcedCalls: { collector: ["blue-egg", "red-egg"], defender: ["worms"] } });
    expect([game.eggCall, game.call]).toEqual(["blue-egg", "worms"]);
    for (let tick = 0; tick < 51; tick++) {
      game.tick();
    }
    expect(game.eggCall).toBe("red-egg");
  });
});
