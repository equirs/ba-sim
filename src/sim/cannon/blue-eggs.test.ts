import { describe, expect, it } from "vitest";
import { EAST_TRAP } from "../arena-layout";
import type { Game } from "../game";
import type { Healer } from "../penance/healers/healer";
import { firstHealer, hiddenDefender, tickUntil } from "../penance/healers/healer-test-game";
import { Runner } from "../penance/runners/runner";
import { setTimers } from "../penance/runners/test-timers";
import { testGame } from "../test-game";
import { tile } from "../tile";
import type { EggColor } from "./cannon";
import { pickEggTarget, type EggTarget } from "./egg-targets";

const EAST_LAUNCHER = tile(40, 34);
const NORTH_OF_TRAP = tile(EAST_TRAP.x, EAST_TRAP.y + 1);

// puts an egg in the air that lands on the tick
function landsOn(game: Game, target: EggTarget, tick: number, color: EggColor = "blue"): void {
  const flight = { color, by: game.defender, from: EAST_LAUNCHER, target, firedOn: tick - 4, landsOn: tick };
  game.cannon.flights.push({ ...flight, distance: 3 });
}

// a runner that eats good food north of the trap on tick 3 and dies on tick 5
function runnerAtTrap(): { game: Game; runner: Runner } {
  const { game } = testGame({ spawnRunners: false });
  const food = { kind: "tofu", tile: NORTH_OF_TRAP, good: true } as const;
  game.ground.add(food);
  const runner = new Runner(1, tile(45, 37), 5);
  setTimers(runner, { npcInt: 1, coreTimer: 0 });
  runner.target = food;
  runner.destination = food.tile;
  game.runners.add(runner);
  return { game, runner };
}

describe("a blue egg on a runner", () => {
  it("freezes it and its timers for 10 ticks, then lets it go on to its food", () => {
    const { game, runner } = runnerAtTrap();
    landsOn(game, runner, 1);
    game.tick();
    const { position } = runner;
    const { coreTimer } = runner.timers;
    tickUntil(game, 11);
    expect(runner).toMatchObject({ position, timers: { coreTimer } });
    game.tick();
    expect(runner.timers.coreTimer).toBe(coreTimer + 1);
    expect(runner.position.y).toBe(position.y - 1);
  });

  it("sends one with no food target to the launcher", () => {
    const { game, runner } = runnerAtTrap();
    runner.target = null;
    landsOn(game, runner, 1);
    game.tick();
    expect(runner.destination).toEqual(EAST_LAUNCHER);
  });

  it("can't be targeted or hit while the stun holds", () => {
    const { game, runner } = runnerAtTrap();
    landsOn(game, runner, 1);
    landsOn(game, runner, 5, "green");
    tickUntil(game, 5);
    expect(pickEggTarget(game, EAST_LAUNCHER, "runner")).toBeNull();
    expect(runner.hits).toEqual([]);
    tickUntil(game, 12);
    expect(pickEggTarget(game, EAST_LAUNCHER, "runner")).toBe(runner);
  });

  it("saves a dying runner without counting a kill, and sets its timers back a tick", () => {
    const { game, runner } = runnerAtTrap();
    landsOn(game, runner, 4);
    tickUntil(game, 4);
    expect(runner).toMatchObject({ dying: false, diedOn: null, timers: { npcInt: 1, coreTimer: 3 } });
    tickUntil(game, 20);
    expect(game.runners.killed).toBe(0);
  });

  it.each([{ landing: 5 }, { landing: 6 }])(
    "counts the death of a runner blued on tick $landing and makes it a zombie",
    ({ landing }) => {
      const { game, runner } = runnerAtTrap();
      landsOn(game, runner, landing);
      tickUntil(game, landing);
      expect(game.runners.killed).toBe(1);
      expect(runner).toMatchObject({
        dying: false,
        deathCounted: true,
        destination: EAST_LAUNCHER,
        timers: { npcInt: 1, coreTimer: 4 },
      });
      tickUntil(game, 30);
      expect(game.runners.list).toEqual([runner]);
      expect(game.traps.east.charges).toBe(2);
    },
  );

  it("keeps the hunt timer a dying runner counted, so its zombie searches on schedule", () => {
    const { game, runner } = runnerAtTrap();
    game.defender.position = tile(40, 34);
    landsOn(game, runner, 5);
    tickUntil(game, 5);
    expect(runner).toMatchObject({ timers: { npcInt: 1, coreTimer: 4, huntTimer: 2 } });
  });

  it("counts a zombie's second death without freeing another spawn slot", () => {
    const { game, runner } = runnerAtTrap();
    landsOn(game, runner, 5);
    tickUntil(game, 5);
    const { alive } = game.runners;
    game.runners.kill(game, runner);
    expect(game.runners).toMatchObject({ killed: 2, alive });
  });
});

describe("a blue egg on a healer", () => {
  // a healer that spawned on tick 10, as a 6s healer does
  function healer() {
    const game = hiddenDefender(9);
    return { game, healer: firstHealer(game) };
  }

  function killOn(game: Game, blued: Healer, tick: number): void {
    tickUntil(game, tick - 1);
    blued.hitpoints = 0;
  }

  it("freezes it and holds back its regeneration for 10 ticks", () => {
    const { game, healer: blued } = healer();
    blued.hitpoints = 50;
    landsOn(game, blued, 105);
    tickUntil(game, 120);
    expect(blued.hitpoints).toBe(50);
    game.tick();
    expect(blued.hitpoints).toBe(51);
  });

  it("makes a zombie of a dead healer, which heads for the launcher and can't die again until it regenerates", () => {
    const { game, healer: blued } = healer();
    killOn(game, blued, 30);
    landsOn(game, blued, 30);
    tickUntil(game, 30);
    expect(game.healers.killed).toBe(1);
    expect(blued).toMatchObject({ dying: false, zombie: true, destination: EAST_LAUNCHER });
    const { position } = blued;
    tickUntil(game, 40);
    expect(blued.position).toEqual(position);
    game.tick();
    expect(blued.position).not.toEqual(position);
    landsOn(game, blued, 100, "red");
    tickUntil(game, 121);
    expect(blued).toMatchObject({ hitpoints: 1, zombie: false, dying: false, hits: [] });
    landsOn(game, blued, 125, "green");
    tickUntil(game, 125);
    const { alive } = game.healers;
    game.tick();
    // a player's egg kills a tick after it lands
    expect(blued.diedOn).toBe(126);
    expect(game.healers).toMatchObject({ killed: 2, alive });
  });

  it("holds regeneration back a tick longer for a blue on its last tick before despawning", () => {
    const { game, healer: blued } = healer();
    // it dies standing still, so it despawns 2 ticks later
    killOn(game, blued, 30);
    landsOn(game, blued, 31);
    tickUntil(game, 31);
    expect(blued.zombie).toBe(true);
    tickUntil(game, 121);
    expect(blued.hitpoints).toBe(0);
    game.tick();
    expect(blued.hitpoints).toBe(1);
  });
});

describe("a blue egg on a fighter", () => {
  it("freezes a living one but doesn't revive a dying one", () => {
    const { game } = testGame({ wave: 2, spawnCombatNpcs: true });
    tickUntil(game, 10);
    const [first] = game.combat.fighter.list;
    landsOn(game, first!, 11);
    tickUntil(game, 11);
    expect(first!.stun.holds(21)).toBe(true);
    first!.diedOn = 22;
    landsOn(game, first!, 22);
    tickUntil(game, 22);
    expect(first!.stun.holds(23)).toBe(false);
  });
});
