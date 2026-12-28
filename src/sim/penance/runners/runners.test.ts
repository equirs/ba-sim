import { describe, expect, it } from "vitest";
import { EAST_TRAP, WAVES_ONE_TO_NINE } from "../../arena-layout";
import type { Game } from "../../game";
import type { GroundItem } from "../../items/ground-items";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";
import { Runner } from "./runner";
import { setTimers } from "./test-timers";
import { runnerPath, stepRunner } from "./runner-movement";

const RUNNER_SPAWN = WAVES_ONE_TO_NINE.runnerSpawn;

function tickTo(game: Game, tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

function placeFood(game: Game, at: Tile, good: boolean): GroundItem {
  const food: GroundItem = { kind: "tofu", tile: at, good };
  game.ground.add(food);
  return food;
}

// a runner already walking to food, so death and eating tests don't depend on targeting
function runnerHeadingFor(game: Game, from: Tile, food: GroundItem): Runner {
  const runner = new Runner(1, from, 5);
  setTimers(runner, { npcInt: 1, coreTimer: 0 });
  runner.target = food;
  runner.destination = food.tile;
  game.runners.add(runner);
  return runner;
}

const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);

describe("runner spawns and free movement", () => {
  it("spawns on tick 10 and walks 5 tiles south while its Npc Int is 1, as in game logs", () => {
    const { game } = testGame({ runnerMovements: ["s"] });
    tickTo(game, 10);
    const runner = game.runners.list[0]!;
    expect(runner.position).toEqual(RUNNER_SPAWN);
    tickTo(game, 14);
    expect(runner.position).toEqual(RUNNER_SPAWN);
    game.tick();
    expect(runner.position).toEqual(tile(36, 46));
    tickTo(game, 19);
    expect(runner.position).toEqual(tile(36, 42));
  });

  it("spawns at (42, 46) in wave 10, as in game logs", () => {
    const { game } = testGame({ wave: 10, runnerMovements: ["s"] });
    tickTo(game, 10);
    const runner = game.runners.list[0]!;
    expect(runner.position).toEqual(tile(42, 46));
    tickTo(game, 19);
    expect(runner.position).toEqual(tile(42, 41));
  });

  it("holds reserves back until a runner leaves", () => {
    const { game } = testGame({ wave: 2 });
    tickTo(game, 30);
    expect(game.runners.alive).toBe(2);
    game.runners.list[0]!.despawnIn = 1;
    game.tick();
    expect(game.runners.escaped).toBe(1);
    tickTo(game, 40);
    expect(game.runners.alive).toBe(2);
    expect(game.runners.list.map((runner) => runner.id)).toEqual([2, 3]);
  });

  it("is blocked by a standing player", () => {
    const { game } = testGame();
    const runner = new Runner(1, tile(36, 42), 5);
    runner.destination = tile(36, 37);
    game.defender.position = tile(36, 41);
    stepRunner(game, runner);
    expect(runner.position).toEqual(tile(36, 42));
  });

  it("stops a west movement blocked for one tick a tile short, since the next hunt state ends it", () => {
    const { game } = testGame({ runnerMovements: ["w"] });
    game.defender.position = tile(RUNNER_SPAWN.x - 1, RUNNER_SPAWN.y);
    tickTo(game, 15);
    game.defender.position = tile(33, 16);
    tickTo(game, 21);
    expect(game.runners.list[0]!.position).toEqual(tile(RUNNER_SPAWN.x - 4, RUNNER_SPAWN.y));
  });

  it("keeps walking to its food after a player blocks it", () => {
    const { game } = testGame();
    const food = placeFood(game, tile(36, 37), true);
    const runner = runnerHeadingFor(game, tile(36, 42), food);
    game.defender.position = tile(36, 41);
    stepRunner(game, runner);
    expect(runner.destination).toEqual(food.tile);
  });
});

describe("runner path", () => {
  it("lists the tiles the runner steps through to its destination", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(36, 42), placeFood(game, NORTH_OF_TRAP, true));
    const path = runnerPath(game, runner);
    const stepped = path.map(() => {
      stepRunner(game, runner);
      return runner.position;
    });
    expect(path).toEqual(stepped);
    expect(path.at(-1)).toEqual(NORTH_OF_TRAP);
  });

  it("ends where a standing player blocks the runner", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(30, 40), placeFood(game, tile(30, 34), true));
    game.defender.position = tile(30, 37);
    expect(runnerPath(game, runner)).toEqual([tile(30, 39), tile(30, 38)]);
  });

  it("ends at the edge of a cannon platform", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(40, 27), placeFood(game, tile(40, 33), true));
    expect(runnerPath(game, runner)).toEqual([tile(40, 28), tile(40, 29)]);
  });

  it("walks through the east cannon's tiles in wave 10, which has no east cannon", () => {
    const { game } = testGame({ wave: 10 });
    const runner = runnerHeadingFor(game, tile(40, 27), placeFood(game, tile(40, 33), true));
    expect(runnerPath(game, runner).at(-1)).toEqual(tile(40, 33));
  });
});

describe("runner targeting", () => {
  it("sees food dropped the same tick, since input is read before runners act", () => {
    const { game, input } = testGame();
    game.defender.position = tile(42, 40);
    game.defender.inventory.add("tofu");
    const runner = new Runner(1, tile(40, 40), 5);
    // its hunt timer starts over on the next tick, so it searches for food
    setTimers(runner, { coreTimer: 2, hunting: true, huntTimer: 2 });
    game.runners.add(runner);
    input.push({ type: "drop", slot: 1 });
    game.tick();
    expect(runner.target?.tile).toEqual(tile(42, 40));
  });

  it("targets on core timer 3 after one free movement", () => {
    const { game } = testGame({ runnerMovements: ["s"] });
    game.defender.position = tile(30, 38);
    tickTo(game, 19);
    const food = placeFood(game, tile(36, 39), true);
    tickTo(game, 22);
    expect(game.runners.list[0]!.target).toBeNull();
    game.tick();
    expect(game.runners.list[0]!.target).toBe(food);
  });

  it("notices food 5 tiles away only from defender level 2", () => {
    for (const [defenderLevel, targets] of [
      [1, false],
      [2, true],
    ] as const) {
      const { game } = testGame({ runnerMovements: ["s"], defenderLevel });
      game.defender.position = tile(30, 38);
      tickTo(game, 19);
      placeFood(game, tile(36, 37), true);
      tickTo(game, 23);
      expect(game.runners.list[0]!.target !== null).toBe(targets);
    }
  });

  it("ignores food while no player is within 15 tiles", () => {
    const { game } = testGame({ runnerMovements: ["s"] });
    tickTo(game, 19);
    placeFood(game, tile(36, 39), true);
    tickTo(game, 23);
    expect(game.runners.list[0]!.target).toBeNull();
  });
});

describe("runner eating", () => {
  it("dies 2 ticks after eating good food at a charged trap, which loses a charge 2 ticks later", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(45, 37), placeFood(game, NORTH_OF_TRAP, true));
    tickTo(game, 2);
    expect(runner.position).toEqual(NORTH_OF_TRAP);
    game.tick();
    expect(runner.dying).toBe(true);
    expect(runner.speech?.text).toBe("Chomp, chomp.");
    tickTo(game, 4);
    expect(game.runners.killed).toBe(0);
    game.tick();
    expect(game.runners.killed).toBe(1);
    tickTo(game, 6);
    expect(game.traps.east.charges).toBe(2);
    game.tick();
    expect(game.traps.east.charges).toBe(1);
    expect(game.runners.list).toEqual([]);
  });

  it("dies on the tick it eats if it was already standing still, and the trap breaks a tick sooner", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, NORTH_OF_TRAP, placeFood(game, NORTH_OF_TRAP, true));
    runner.ticksStandingStill = 5;
    game.tick();
    expect(game.runners.killed).toBe(1);
    tickTo(game, 3);
    expect(game.traps.east.charges).toBe(2);
    game.tick();
    expect(game.traps.east.charges).toBe(1);
  });

  it("doesn't count a killed runner twice while it leaves", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(45, 37), placeFood(game, NORTH_OF_TRAP, true));
    while (runner.diedOn === null) {
      game.tick();
    }
    expect(game.runners.left).toBe(game.runners.counts.total - 1);
  });

  describe("game messages", () => {
    const BROKE = "A Penance Runner broke the trap to the east!";
    const allDead = (stamp: string) =>
      `All of the Penance @mes_hl_blu@Runners</col> have been killed! @mes_hl_blu@${stamp}</col>`;
    const brokeMessages = (game: Game) => game.messages.filter(({ text }) => text === BROKE);

    // kills a runner at the trap, by the trap unless an egg kills it, and returns the tick it died
    function killAtTrap(game: Game, { byTrap = true } = {}): number {
      const food = placeFood(game, tile(EAST_TRAP.x, EAST_TRAP.y + 1), true);
      const runner = runnerHeadingFor(game, food.tile, food);
      runner.ticksStandingStill = 2;
      runner.dying = true;
      runner.trapKill = byTrap;
      game.tick();
      return runner.diedOn!;
    }

    it("keeps the trap's charges when an egg kills a runner beside it", () => {
      const { game } = testGame();
      game.traps.east.charges = 1;
      killAtTrap(game, { byTrap: false });
      for (let i = 0; i < 5; i++) {
        game.tick();
      }
      expect(game.runners.list).toEqual([]);
      expect(game.traps.east.charges).toBe(1);
      expect(brokeMessages(game)).toEqual([]);
    });

    it("tells only the defender when a runner takes the trap's last charge, as it dies", () => {
      const { game } = testGame();
      game.traps.east.charges = 1;
      const died = killAtTrap(game);
      expect(brokeMessages(game)).toEqual([{ tick: died, text: BROKE, to: game.defender }]);
    });

    it("stays quiet while the trap keeps a charge", () => {
      const { game } = testGame();
      killAtTrap(game);
      expect(brokeMessages(game)).toEqual([]);
    });

    it("counts a charge a leaving runner hasn't spent yet", () => {
      const { game } = testGame();
      killAtTrap(game);
      expect(game.traps.east.charges).toBe(2);
      killAtTrap(game);
      expect(brokeMessages(game)).toHaveLength(1);
    });

    it("tells everyone when the last runner dies, after the trap message", () => {
      const { game } = testGame();
      game.traps.east.charges = 1;
      game.runners.killed = game.runners.counts.total - 1;
      const died = killAtTrap(game);
      const text = allDead(`[${(died * 0.6).toFixed(1)}]`);
      expect(game.messages.slice(-2).map((message) => message.text)).toEqual([BROKE, text]);
      expect(game.messages.at(-1)).toEqual({ tick: died, text, to: null });
    });
  });

  it("survives good food at a broken trap", () => {
    const { game } = testGame();
    game.traps.east.charges = 0;
    const runner = runnerHeadingFor(game, NORTH_OF_TRAP, placeFood(game, NORTH_OF_TRAP, true));
    game.tick();
    expect(runner.dying).toBe(false);
    expect(game.ground.at(NORTH_OF_TRAP)).toEqual([]);
  });

  it("walks to the row 4 north of the trap after eating bad food", () => {
    const { game } = testGame();
    const runner = runnerHeadingFor(game, tile(40, 30), placeFood(game, tile(40, 30), false));
    game.tick();
    expect(runner.speech?.text).toBe("Blughhhh.");
    expect(runner.destination).toEqual(tile(40, EAST_TRAP.y + 4));
    expect(runner.dying).toBe(false);
  });

  it("walks to the row 4 south of the trap after eating bad food in wave 10, as in game logs", () => {
    const { game } = testGame({ wave: 10 });
    const runner = runnerHeadingFor(game, tile(41, 34), placeFood(game, tile(41, 34), false));
    game.tick();
    expect(runner.destination).toEqual(tile(41, EAST_TRAP.y - 4));
  });
});

describe("runner escapes", () => {
  it("leaves through the cave 3 ticks after reaching it as its core timer starts over", () => {
    const { game } = testGame();
    const runner = new Runner(1, tile(30, 14), 5);
    setTimers(runner, { npcInt: 1, coreTimer: 4 });
    game.runners.add(runner);
    game.tick();
    expect(runner.speech?.text).toBe("Raaa!");
    tickTo(game, 3);
    expect(game.runners.list).toHaveLength(1);
    game.tick();
    expect(game.runners.list).toEqual([]);
    expect(game.runners.escaped).toBe(1);
    expect(game.runners.alive).toBe(0);
  });
});
