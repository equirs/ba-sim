import { describe, expect, it } from "vitest";
import { HEALER_SCENARIOS } from "../sim/healers/healer-control";
import { waveTick } from "../sim/schedule";
import { presetWave } from "../sim/scripting/preset";
import { play } from "../sim/scripting/sweep";
import type { Tile } from "../sim/tile";
import { preset } from "./catalog";

const options = { ...presetWave(preset("60s")), depth: 1, maxTicks: 220 };

describe("60s wave 6 timing", () => {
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
