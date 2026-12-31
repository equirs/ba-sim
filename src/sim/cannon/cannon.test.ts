import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";
import { eggFlightTicks, HOPPER_CAP } from "../../ba-sim/mechanics";

const EAST_LAUNCHER = tile(40, 34);
const BELOW_LAUNCHER = tile(40, 33);

// a shooter with the east launcher's menu open, and healers that stay put at the tiles
function atLauncher(healerTiles: readonly Tile[]) {
  const healerControl = { all: { roam: "stay", prefer: ["healer"] } } as const;
  const { game } = testGame({ wave: 5, healerControl });
  game.cannon.load("red", 5);
  game.cannon.load("green", 5);
  const input = new InputQueue();
  const player = game.addPlayer(BELOW_LAUNCHER, "attacker", input);
  player.launcher = EAST_LAUNCHER;
  game.defender.position = tile(16, 16);
  game.tick();
  for (const at of healerTiles) {
    game.healers.spawnIfRoom(game);
    const healer = game.healers.list.at(-1)!;
    healer.position = at;
    healer.previousPosition = at;
    healer.destination = at;
    healer.lastSprayed = "player";
    healer.nextSearchOn = Number.POSITIVE_INFINITY;
    healer.nextPoisonOn = Number.POSITIVE_INFINITY;
  }
  return { game, input, player, healers: game.healers.list };
}

describe("eggFlightTicks", () => {
  it("lands on the first tick after the projectile's cycles", () => {
    expect([2, 3, 4, 9, 10, 15, 16].map(eggFlightTicks)).toEqual([4, 4, 5, 5, 6, 6, 7]);
  });
});

describe("firing an egg", () => {
  it("hits for 1 on landing with a green egg", () => {
    const { game, input, healers } = atLauncher([tile(42, 31)]);
    const fired = game.ticks + 1;
    input.push({ type: "fire", egg: "green", at: "healer" });
    while (game.ticks < fired + 4) {
      expect(healers[0]!.hits).toEqual([]);
      game.tick();
    }
    expect(healers[0]!.lastHit).toMatchObject({ amount: 1, tick: fired + 4 });
  });

  it("hits for 3 the tick after landing with a red egg", () => {
    const { game, input, healers } = atLauncher([tile(42, 31)]);
    const fired = game.ticks + 1;
    input.push({ type: "fire", egg: "red", at: "healer" });
    while (game.ticks < fired + 5) {
      expect(healers[0]!.hits).toEqual([]);
      game.tick();
    }
    expect(healers[0]!.lastHit).toMatchObject({ amount: 3, tick: fired + 5 });
  });

  it("takes the distance from before the target's step", () => {
    const { game, healers, player } = atLauncher([tile(40, 39)]);
    healers[0]!.previousPosition = tile(40, 37);
    game.cannon.fire(game, { by: player, from: EAST_LAUNCHER, color: "green", at: "healer" });
    expect(game.cannon.flights[0]!.landsOn - game.ticks).toBe(4);
  });

  it("stalls the shooter for the flight, so the next shot comes a tick after", () => {
    const { game, input, player } = atLauncher([tile(42, 31)]);
    input.push({ type: "fire", egg: "green", at: "healer" });
    game.tick();
    const fired = game.ticks;
    expect(player.activity).toMatchObject({ kind: "shoot", finishesOn: fired + 4 });
    while (game.ticks < fired + 4) {
      input.push({ type: "fire", egg: "green", at: "healer" });
      game.tick();
    }
    expect(game.cannon.flights.filter(({ firedOn }) => firedOn > fired)).toEqual([]);
    input.push({ type: "fire", egg: "green", at: "healer" });
    game.tick();
    expect(game.cannon.flights.at(-1)!.firedOn).toBe(fired + 5);
  });

  it("takes the nearest of the kind, and leaves the rest", () => {
    const { game, input, healers } = atLauncher([tile(30, 45), tile(40, 37)]);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    expect(game.cannon.flights[0]!.target).toBe(healers[1]);
  });

  it("fires nothing with no target in 15 tiles, and leaves the shooter free", () => {
    const { game, input, player } = atLauncher([tile(16, 34)]);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    expect(game.cannon.flights).toEqual([]);
    expect(player.activity).toBeNull();
  });

  it("needs the menu open", () => {
    const { game, input, player } = atLauncher([tile(42, 31)]);
    player.launcher = null;
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    expect(game.cannon.flights).toEqual([]);
  });

  it("closes the menu on a walk", () => {
    const { game, input, player } = atLauncher([]);
    input.push({ type: "walk", target: tile(40, 30) });
    game.tick();
    expect(player.launcher).toBeNull();
  });
});

describe("the egg count", () => {
  it("falls at once, though the shooter sees it fall 4 ticks after the shot", () => {
    const { game, input, player } = atLauncher([tile(42, 31)]);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    const fired = game.ticks;
    expect(game.cannon.countSeenBy(game.defender, "red", game.ticks)).toBe(4);
    while (game.ticks < fired + 4) {
      expect(game.cannon.countSeenBy(player, "red", game.ticks)).toBe(5);
      game.tick();
    }
    expect(game.cannon.countSeenBy(player, "red", game.ticks)).toBe(4);
  });

  it("lets two shooters fire a single red only once", () => {
    const { game, input, player } = atLauncher([tile(42, 31)]);
    for (let shot = 0; shot < 4; shot++) {
      game.cannon.fire(game, { by: player, from: EAST_LAUNCHER, color: "red", at: "healer" });
    }
    const otherInput = new InputQueue();
    const other = game.addPlayer(tile(41, 33), "collector", otherInput);
    other.launcher = EAST_LAUNCHER;
    input.push({ type: "fire", egg: "red", at: "healer" });
    otherInput.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    expect(game.cannon.shots).toHaveLength(5);
    expect(game.cannon.count("red")).toBe(0);
  });

  it("holds while the scroller is stalled, which dupes eggs", () => {
    const { game, input } = atLauncher([tile(42, 31)]);
    game.schedule.stall(game.ticks + 1, 8);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    for (let tick = 0; tick < 6; tick++) {
      game.tick();
      expect(game.cannon.count("red")).toBe(5);
    }
    game.tick();
    game.tick();
    expect(game.cannon.count("red")).toBe(4);
  });

  it("holds at most 5 of a color", () => {
    const { game } = atLauncher([]);
    expect(game.cannon.load("red", 2)).toBe(0);
    expect(game.cannon.count("red")).toBe(HOPPER_CAP);
  });
});

describe("a shot's effect on the scroller's stalls", () => {
  const shotDuringStall = () => {
    const { game, input } = atLauncher([tile(42, 31)]);
    game.schedule.stall(game.ticks + 1, 5);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    return game.schedule.isStalled(game.ticks + 1);
  };

  it("breaks the scroller's open interface once their queue runs", () => {
    const { game, input } = atLauncher([tile(42, 31)]);
    game.schedule.clickPrayer(false);
    input.push({ type: "fire", egg: "red", at: "healer" });
    game.tick();
    game.tick();
    expect(game.schedule.interfaces.open).toBeNull();
  });

  it("never cancels a stall", () => {
    expect(shotDuringStall()).toBe(true);
  });
});

describe("green poison", () => {
  it("hits a clean healer once until a second green starts its timer, then 5 more times", () => {
    const { game, healers, player } = atLauncher([tile(42, 31)]);
    const healer = healers[0]!;
    game.cannon.fire(game, { by: player, from: EAST_LAUNCHER, color: "green", at: "healer" });
    const landed = game.ticks + 4;
    while (game.ticks < landed + 40) {
      game.tick();
    }
    expect(healer.hits.map(({ tick }) => tick - landed)).toEqual([0]);
    game.cannon.fire(game, { by: player, from: EAST_LAUNCHER, color: "green", at: "healer" });
    const second = game.ticks + 4;
    while (game.ticks < second + 200) {
      game.tick();
    }
    expect(healer.hits.map(({ tick }) => tick - second)).toEqual([landed - second, 0, 30, 60, 90, 120, 150]);
  });

  it("hits a runner for 1 every 5 ticks, which kills it", () => {
    const { game, input } = testGame({ spawnHealers: false });
    const player = game.addPlayer(BELOW_LAUNCHER, "attacker", input);
    game.cannon.load("green", 5);
    game.tick();
    game.runners.spawnIfRoom(game);
    const runner = game.runners.list[0]!;
    runner.position = tile(40, 31);
    runner.previousPosition = runner.position;
    game.cannon.fire(game, { by: player, from: EAST_LAUNCHER, color: "green", at: "runner" });
    const landed = game.ticks + 4;
    while (game.ticks < landed + 21) {
      game.tick();
    }
    expect(runner.hits.map(({ tick }) => tick - landed)).toEqual([0, 5, 10, 15, 20]);
    expect(runner.dying).toBe(true);
  });
});

describe("a red egg's splash", () => {
  it("reaches 3 tiles, stops rolling at a miss, and shows 0 on the rest", () => {
    const { game, input, healers } = atLauncher([tile(40, 37), tile(40, 40), tile(41, 39), tile(40, 41)]);
    const splashes = [true, false];
    game.rolls.splash = () => splashes.shift() ?? false;
    input.push({ type: "fire", egg: "red", at: "healer" });
    const fired = game.ticks + 1;
    while (game.ticks < fired + 5) {
      game.tick();
    }
    const amounts = healers.map((healer) => healer.lastHit?.amount);
    expect(amounts[0]).toBe(3);
    expect([amounts[1], amounts[2]].sort()).toEqual([0, 1]);
    expect(amounts[3]).toBeUndefined();
  });
});

describe("opening a launcher", () => {
  it("walks next to it and opens after the arrive delay", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(tile(40, 31), "collector", input);
    input.push({ type: "interact", target: { kind: "launcher", tile: EAST_LAUNCHER } });
    game.tick();
    expect(player.position).toEqual(BELOW_LAUNCHER);
    expect(player.launcher).toBeNull();
    game.tick();
    expect(player.launcher).toBeNull();
    game.tick();
    expect(player.launcher).toEqual(EAST_LAUNCHER);
  });

  it.each([
    { side: "west", from: tile(39, 34) },
    { side: "north", from: tile(40, 35) },
  ])("walks to the tile south of it from its $side side", ({ from }) => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(from, "collector", input);
    input.push({ type: "interact", target: { kind: "launcher", tile: EAST_LAUNCHER } });
    for (let ticks = 0; ticks < 15 && player.launcher === null; ticks++) {
      game.tick();
    }
    expect(player.launcher).toEqual(EAST_LAUNCHER);
    expect(player.position).toEqual(BELOW_LAUNCHER);
  });
});
