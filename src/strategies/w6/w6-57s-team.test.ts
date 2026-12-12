import { describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import { HEALER_SCENARIOS } from "../../sim/penance/healers/healer-control";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { play } from "../../sim/scripting/sweep";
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

function watch(seed: number, onTick: (game: Game) => void) {
  return play({ ...team, seed }, SOUTH, onTick);
}

describe("the 57s team", () => {
  it("holds a first call of red or green eggs until 32.4, and leaves blue to change at 30.6", () => {
    const seen = new Set<string>();
    for (const seed of seeds) {
      let first = "";
      let change = 0;
      let foods = "";
      watch(seed, (game) => {
        first ||= game.eggCall;
        foods ||= game.call;
        if (change === 0 && game.call !== foods) {
          change = game.ticks;
        }
      });
      seen.add(first);
      expect(change).toBe(waveTick(first === "blue-egg" ? 30.6 : 32.4));
    }
    expect(seen.size).toBe(3);
  });

  it("has the collector load a real red or green egg just after the 36s spawns, on every first call", () => {
    const loads = seeds.map((seed) => {
      let loadedBy = 0;
      watch(seed, (game) => {
        if (game.ticks === waveTick(39.0)) {
          loadedBy = game.cannon.count("red") + game.cannon.count("green");
        }
      });
      return loadedBy;
    });
    expect(loads.every((count) => count > 0)).toBe(true);
    expect(Math.max(...loads)).toBeLessThanOrEqual(2);
  });

  // the 2a joins when its cleanup leaves time, which comes first when attacker rng is bad (user)
  it("keeps an egg loaded until the cape, which holds the count while the collector and defender fire", () => {
    for (const seed of seeds) {
      const shooters = new Set<string>();
      let loadedAtCape = 0;
      let early = 0;
      let loadedBefore = 0;
      watch(seed, (game) => {
        const count = game.cannon.count("red") + game.cannon.count("green");
        if (game.ticks === waveTick(39.0)) {
          loadedBefore = count;
        }
        if (game.ticks === CAPE_START) {
          loadedAtCape = count;
        }
        for (const { player, role } of game.participants) {
          if (
            player.appearance.animation?.kind === "shoot" &&
            player.appearance.animation.tick === game.ticks &&
            player.activity?.kind === "shoot"
          ) {
            if (game.ticks < CAPE_START) {
              early++;
            } else {
              shooters.add(role);
            }
          }
        }
      });
      if (loadedBefore > 0) {
        expect(loadedAtCape).toBeGreaterThan(0);
        expect(early).toBeLessThan(loadedBefore);
        expect([...shooters]).toEqual(expect.arrayContaining(["collector", "defender"]));
      }
    }
  });

  it("gives the 36s 9 foods with eggs loaded, so the healers die by 57.0 unless another healer takes the shots", () => {
    const ends = seeds.map((seed) => {
      let foods = 0;
      const result = watch(seed, (game) => {
        foods = game.healers.list.find(({ id }) => id === 5)?.foodsEaten ?? foods;
      });
      // a healer taking the 36s's eggs leaves it alive past 57.0, and it gets another food
      expect(foods).toBeLessThanOrEqual(result.healersDeadTick === waveTick(57.0) ? 9 : 10);
      return result.healersDeadTick;
    });
    // the cannon hits the nearest healer, so a healer closer to the launcher than the 36s takes its eggs. The main
    // can hold the check a few ticks past the last death when the healers are out of view.
    expect(ends.filter((tick) => tick === waveTick(57.0)).length).toBeGreaterThanOrEqual(seeds.length * 0.9);
  });

  it("restocks late to finish the first call's code, calls 60 and blocks the 42s on (37, 34) by 48.0", () => {
    // the user's seed with UI defaults, where the 24s and 12s miss their last foods by the usual restock
    const code = [6, 5, 3, 4];
    let foods: number[] = [];
    let blockedBy = Infinity;
    let called = false;
    const result = play({ ...presetWave(preset("57s")), maxTicks: 220, depth: 0, seed: 1797095396583 }, [], (game) => {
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
