import { beforeAll, describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../scripting/preset";
import { play, sweep } from "../../scripting/run/sweep";
import { preset } from "../catalog";

const SOUTH = ["s", "s", "s", "s", "s", "s"];
const CAPE_START = waveTick(47.4);
const team = {
  ...presetWave(preset("57s")),
  depth: 1,
  maxTicks: 220,
  healerControl: HEALER_SCENARIOS.best,
  attackersPotted: true,
};
const seeds = Array.from({ length: 24 }, (_, i) => i + 1);

// what the tests check of a wave
interface Watched {
  firstEgg: string;
  callChangedOn: number;
  loadedAt39: number;
  loadedAtCape: number;
  shotsBeforeCape: number;
  /** The roles that shot during the cape. */
  readonly shooters: Set<string>;
  /** How many foods the 36s healer ate. */
  thirtySixFoods: number;
  healersDeadTick: number | null;
}

function watch(seed: number): Watched {
  const seen: Watched = {
    firstEgg: "",
    callChangedOn: 0,
    loadedAt39: 0,
    loadedAtCape: 0,
    shotsBeforeCape: 0,
    shooters: new Set(),
    thirtySixFoods: 0,
    healersDeadTick: null,
  };
  let firstFood = "";
  const { healersDeadTick } = play({ ...team, seed }, SOUTH, (game) => {
    seen.firstEgg ||= game.eggCall;
    firstFood ||= game.call;
    if (seen.callChangedOn === 0 && game.call !== firstFood) {
      seen.callChangedOn = game.ticks;
    }
    seen.thirtySixFoods = game.healers.list.find(({ id }) => id === 5)?.foodsEaten ?? seen.thirtySixFoods;
    watchCannon(game, seen);
  });
  return { ...seen, healersDeadTick };
}

function watchCannon(game: Game, seen: Watched): void {
  const loaded = game.cannon.count("red") + game.cannon.count("green");
  if (game.ticks === waveTick(39.0)) {
    seen.loadedAt39 = loaded;
  }
  if (game.ticks === CAPE_START) {
    seen.loadedAtCape = loaded;
  }
  for (const { player, role } of game.participants) {
    const { animation } = player.appearance;
    const shot = animation?.kind === "shoot" && animation.tick === game.ticks && player.activity?.kind === "shoot";
    if (shot && game.ticks < CAPE_START) {
      seen.shotsBeforeCape++;
    } else if (shot) {
      seen.shooters.add(role);
    }
  }
}

describe("the 57s team", () => {
  let waves: Watched[];
  beforeAll(() => {
    waves = seeds.map(watch);
  });

  it("holds a first call of red or green eggs until 32.4, and leaves blue to change at 30.6", () => {
    for (const { firstEgg, callChangedOn } of waves) {
      expect(callChangedOn).toBe(waveTick(firstEgg === "blue-egg" ? 30.6 : 32.4));
    }
    expect(new Set(waves.map(({ firstEgg }) => firstEgg)).size).toBe(3);
  });

  it("has the collector load a real red or green egg just after the 36s spawns, on every first call", () => {
    const loads = waves.map(({ loadedAt39 }) => loadedAt39);
    expect(loads.every((count) => count > 0)).toBe(true);
    expect(Math.max(...loads)).toBeLessThanOrEqual(2);
  });

  // the 2a joins when its cleanup leaves time, which comes first when attacker rng is bad
  it("keeps an egg loaded until the cape, which holds the count while the collector and defender fire", () => {
    for (const { loadedAt39, loadedAtCape, shotsBeforeCape, shooters } of waves) {
      if (loadedAt39 > 0) {
        expect(loadedAtCape).toBeGreaterThan(0);
        expect(shotsBeforeCape).toBeLessThan(loadedAt39);
        expect([...shooters]).toEqual(expect.arrayContaining(["collector", "defender"]));
      }
    }
  });

  it("gives the 36s 9 foods with eggs loaded, so the healers die by 57.0 unless another healer takes the shots", () => {
    const onTime = waves.filter(({ healersDeadTick }) => healersDeadTick === waveTick(57.0));
    for (const wave of waves) {
      // a healer taking the 36s's eggs leaves it alive past 57.0, and it gets another food
      expect(wave.thirtySixFoods).toBeLessThanOrEqual(onTime.includes(wave) ? 9 : 10);
    }
    // the cannon hits the nearest healer, so a healer closer to the launcher than the 36s takes its eggs. The main
    // can hold the check a few ticks past the last death when the healers are out of view.
    expect(onTime.length).toBeGreaterThanOrEqual(seeds.length * 0.9);
  });

  it.each(["s", "e", "w"])("ends at 57.0 whatever runners 2 to 4 do first after one that goes %s", (first) => {
    for (const result of sweep({ ...team, seed: 1, runners: 4, prefix: [first] })) {
      expect(result.failures).toEqual([]);
      expect(result.waveEndTick).toBe(waveTick(57.0));
      expect(result.notes.filter(({ label }) => label.startsWith("seen"))).toEqual([]);
    }
  });

  it("restocks late to finish the first call's code, calls 60 and blocks the 42s on (37, 34) by 48.0", () => {
    // a seed with UI defaults, where the 24s and 12s miss their last foods by the usual restock
    const code = [6, 5, 3, 4];
    let foods: number[] = [];
    let blockedBy = Infinity;
    let called = false;
    const result = play({ ...presetWave(preset("57s")), maxTicks: 220, depth: 0, seed: 1797095396585 }, [], (game) => {
      const healer = game.participants.find(({ role }) => role === "healer")!.player;
      if (game.ticks === waveTick(33.6)) {
        foods = code.map((_, i) => game.healers.list.find(({ id }) => id === i + 1)?.foodsEaten ?? 0);
      }
      if (blockedBy === Infinity && healer.position.x === 37 && healer.position.y === 34) {
        blockedBy = game.ticks;
      }
      called ||= game.messages.some(({ from, text }) => from === healer && text === "60");
    });
    expect(foods).toEqual(code);
    expect(called).toBe(true);
    expect(blockedBy).toBeLessThanOrEqual(waveTick(48.0));
    expect(result.waveEndTick).toBeLessThanOrEqual(waveTick(60.0));
  });
});
