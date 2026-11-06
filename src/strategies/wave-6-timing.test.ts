import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../sim/healers/healer-control";
import { waveTick } from "../sim/schedule";
import { presetWave } from "../sim/scripting/preset";
import { play } from "../sim/scripting/sweep";
import type { Tile } from "../sim/tile";
import { preset } from "./catalog";

const options = { ...presetWave(preset("60s")), depth: 1, maxTicks: 220 };

describe("57s wave 6 lure", () => {
  const fiftySeven = { ...presetWave(preset("57s")), depth: 1, maxTicks: 220 };
  // the recording's seed and movements
  const recorded = { ...fiftySeven, seed: 1793988372868 };

  it("lands the player 1 north of the 36s for its first food at 45.0, on any healer scenario", () => {
    for (const healerControl of Object.values(HEALER_SCENARIOS)) {
      let player: Tile | undefined;
      let thirtySix: Tile | undefined;
      let firstFood: number | null = null;
      play({ ...recorded, healerControl }, ["s", "s", "s", "s", "es", "s"], (game) => {
        const healer = game.healers.list.find(({ id }) => id === 5);
        if (game.ticks === waveTick(44.4)) {
          player = game.participants.find(({ role }) => role === "healer")!.player.position;
          thirtySix = healer?.position;
        }
        if (firstFood === null && (healer?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
        }
      });
      expect(thirtySix).toEqual({ x: 37, y: 33 });
      expect(player).toEqual({ x: 37, y: 34 });
      expect(firstFood).toBe(waveTick(45.0));
    }
  });

  it("has the main bring the 42s onto the player, who feeds both from one tile", () => {
    let fortyTwo: Tile | undefined;
    let player: Tile | undefined;
    const result = play(recorded, ["s", "s", "s", "s", "es", "s"], (game) => {
      if (game.ticks === waveTick(48.0)) {
        fortyTwo = game.healers.list.find(({ id }) => id === 6)?.position;
        player = game.participants.find(({ role }) => role === "healer")!.player.position;
      }
    });
    expect(fortyTwo).toEqual({ x: 37, y: 35 });
    expect(player).toEqual({ x: 37, y: 34 });
    expect(result.healerDeathTicks.slice(4)).toEqual([57.0, 57.6].map(waveTick));
  });

  it("feeds the code on the recorded wave, which kills the 6s and 12s in time for the 36s and 42s", () => {
    const result = play(recorded, ["s", "s", "s", "s", "es", "s"]);
    expect(result.failures).toEqual([]);
    expect(result.healerDeathTicks.slice(0, 2)).toEqual([36.0, 42.0].map(waveTick));
  });
});

describe("60s wave 6 timing", () => {
  it("lands the 42s's first food at 46.2 from the block, whenever the player arrives", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    for (const seed of [3, 4]) {
      let firstFood: number | null = null;
      let player: Tile | undefined;
      play({ ...random, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const fortyTwo = game.healers.list.find((healer) => healer.id === 5);
        if (firstFood === null && (fortyTwo?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
          player = game.participants.find(({ role }) => role === "healer")!.player.position;
        }
      });
      expect(firstFood).toBe(waveTick(46.2));
      expect(player).toEqual({ x: 46, y: 39 });
    }
  });

  it("lands the 18s's first food in its window, even when the 6s and 12s still need food", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    // the 18s walks up to the player while they chase the 6s, which used to make its first food late
    for (const seed of [75, 89, 102, 110, 147, 166, 181]) {
      let firstFood: number | null = null;
      play({ ...random, seed }, ["s", "s", "s", "s", "s", "s"], (game) => {
        const eighteen = game.healers.list.find((healer) => healer.id === 3);
        if (firstFood === null && (eighteen?.foodsEaten ?? 0) > 0) {
          firstFood = game.ticks;
        }
      });
      expect(firstFood).not.toBeNull();
      expect(firstFood!).toBeLessThan(waveTick(21.0));
    }
  });

  it("stays on the north food until the 37.8 click, even when the repair ends early", () => {
    for (const movements of [
      ["s", "e", "e", "s", "s", "s"],
      ["s", "s", "s", "s", "s", "s"],
    ]) {
      let at378: Tile | undefined;
      play({ ...options, seed: 1 }, movements, (game) => {
        if (game.ticks === waveTick(37.8)) {
          at378 = game.defender.position;
        }
      });
      expect(at378).toEqual({ x: 45, y: 35 });
    }
  });

  it("lures the 42 from next to the trap when the north repair ends too late for the relure", () => {
    const random = { ...options, healerControl: HEALER_SCENARIOS.random };
    let at: Tile | undefined;
    let chargesAtMulti: number | undefined;
    const result = play({ ...random, seed: 5 }, ["e", "w", "s", "s", "e", "s"], (game) => {
      if (game.ticks === waveTick(48.0)) {
        at = game.healers.list.find((healer) => healer.id === 5)?.position;
      }
      if (game.ticks === waveTick(54.0)) {
        chargesAtMulti = game.traps.east.charges;
      }
    });
    expect(result.notes.map((note) => note.label)).toContain("late relure from next to the trap");
    expect(at).toEqual({ x: 47, y: 39 });
    expect(chargesAtMulti).toBe(2);
    expect(result.allDeadTick).not.toBeNull();
  });
});
