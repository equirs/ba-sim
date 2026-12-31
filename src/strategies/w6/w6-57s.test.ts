import { describe, expect, it } from "vitest";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { Game } from "../../sim/game";
import type { Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TEAM = preset("57s");
const CAPE_START = waveTick(47.4);
// every first call and the one after it
const EGG_CALLS = ["r g", "g b", "b r"];

const healerById = (game: Game, id: number) => game.healers.list.find((healer) => healer.id === id);
const eggsLoaded = (game: Game) => game.cannon.count("red") + game.cannon.count("green");

/** Returns the roles that fired the cannon this tick. */
function shootersOn(game: Game): string[] {
  return game.participants
    .filter(({ player }) => {
      const { animation } = player.appearance;
      return animation?.kind === "shoot" && animation.tick === game.ticks;
    })
    .map(({ role }) => role);
}

describe("57s wave 6 lures", () => {
  it("land the player 1 north of the 36s for its first food at 45.0", () => {
    let player: Tile | undefined;
    let thirtySix: Tile | undefined;
    let firstFood: number | null = null;
    playFixed(TEAM, { until: 48.0 }, (game, scripted) => {
      const healer = healerById(game, 5);
      if (game.ticks === waveTick(44.4)) {
        player = scripted.playerOf("healer")!.position;
        thirtySix = healer?.position;
      }
      firstFood ??= (healer?.foodsEaten ?? 0) > 0 ? game.ticks : null;
    });
    expect(thirtySix).toEqual({ x: 37, y: 33 });
    expect(player).toEqual({ x: 37, y: 34 });
    expect(firstFood).toBe(waveTick(45.0));
  });

  it("have the main bring the 42s onto the player, who feeds both from one tile", () => {
    let player: Tile | undefined;
    let fortyTwo: Tile | undefined;
    playFixed(TEAM, { until: 48.0 }, (game, scripted) => {
      player = scripted.playerOf("healer")!.position;
      fortyTwo = healerById(game, 6)?.position;
    });
    expect(fortyTwo).toEqual({ x: 37, y: 35 });
    expect(player).toEqual({ x: 37, y: 34 });
  });
});

describe("57s wave 6 healer", () => {
  it("feeds the code, which kills the 6s and 12s in time for the 36s and 42s", () => {
    const { healerDeathTicks } = playFixed(TEAM, { until: 48.0 });
    expect(healerDeathTicks.slice(0, 2)).toEqual([36.0, 42.0].map(waveTick));
  });

  // the 12s roams off, so it's short of the code by the usual restock
  it("restocks late to finish the first call's code, calls 60 and blocks the 42s on (37,34) by 48.0", () => {
    let foods: number[] = [];
    let blockedBy: number | null = null;
    let called = false;
    const result = playFixed(TEAM, { healers: { 2: "h (98,65)" } }, (game, scripted) => {
      const healer = scripted.playerOf("healer")!;
      if (game.ticks === waveTick(33.6)) {
        foods = [1, 2, 3, 4].map((id) => healerById(game, id)?.foodsEaten ?? 0);
      }
      blockedBy ??= healer.position.x === 37 && healer.position.y === 34 ? game.ticks : null;
      called ||= game.messages.some(({ from, text }) => from === healer && text === "60");
    });
    expect(foods).toEqual([6, 5, 3, 4]);
    expect(called).toBe(true);
    expect(blockedBy).toBeLessThanOrEqual(waveTick(48.0));
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(60.0));
  });
});

describe("57s wave 6 eggs", () => {
  // what the tests check of a wave with the egg calls
  function watch(c: string) {
    const seen = { changedOn: 0, loadedAt39: 0, loadedAtCape: 0, shooters: new Set<string>(), foods: 0 };
    let first = "";
    const fixed: FixedWave = { calls: { c } };
    const { healersDeadTick } = playFixed(TEAM, fixed, (game) => {
      first ||= game.call;
      seen.changedOn ||= game.call === first ? 0 : game.ticks;
      seen.loadedAt39 = game.ticks === waveTick(39.0) ? eggsLoaded(game) : seen.loadedAt39;
      seen.loadedAtCape = game.ticks === CAPE_START ? eggsLoaded(game) : seen.loadedAtCape;
      seen.foods = healerById(game, 5)?.foodsEaten ?? seen.foods;
      if (game.ticks >= CAPE_START) {
        shootersOn(game).forEach((role) => seen.shooters.add(role));
      }
    });
    return { ...seen, healersDeadTick };
  }

  it("hold a first call of red or green with a shrink until 32.4, and let blue change at 30.6", () => {
    expect(EGG_CALLS.map((calls) => watch(calls).changedOn)).toEqual([32.4, 32.4, 30.6].map(waveTick));
  });

  it.each(EGG_CALLS)("are loaded just after the 36s spawns and fired during the cape on %s", (calls) => {
    const { loadedAt39, loadedAtCape, shooters } = watch(calls);
    expect(loadedAt39).toBeGreaterThan(0);
    expect(loadedAtCape).toBeGreaterThan(0);
    expect([...shooters]).toEqual(expect.arrayContaining(["collector", "defender"]));
  });

  it.each(EGG_CALLS)("save the 36s its 10th food, and the healers die by 57.0 on %s", (calls) => {
    const { foods, healersDeadTick } = watch(calls);
    expect(foods).toBe(9);
    expect(healersDeadTick).toBe(waveTick(57.0));
  });
});

describe("57s wave 6 cape", () => {
  // the 12s roams off, which leaves the last healer spawning at 48.0
  it.each([
    [36.0, { 2: "h 15.6(1,90)" }],
    [42.0, { 2: "h (1,67)", 3: "h (17,69)" }],
  ])("waits until a late healer is out, and the collector lures the 36s that spawned at %d", (spawn, healers) => {
    const spawnedOn = new Map<number, number>();
    let firstStall: number | null = null;
    let lured = false;
    playFixed(TEAM, { healers, calls: { c: "b" }, until: 60.0 }, (game, scripted) => {
      game.healers.list.forEach((healer) => spawnedOn.set(healer.id, healer.spawnedOn));
      firstStall ??= game.schedule.isStalled(game.ticks) ? game.ticks : null;
      const target = healerById(game, 5)?.target;
      lured ||= target?.kind === "player" && target.player === scripted.playerOf("collector");
    });
    expect([spawnedOn.get(5), spawnedOn.get(6)]).toEqual([spawn, 48.0].map(waveTick));
    expect(firstStall).toBe(waveTick(53.4));
    expect(lured).toBe(true);
  });
});
