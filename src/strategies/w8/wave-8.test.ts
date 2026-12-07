import { describe, expect, it } from "vitest";
import { waveTick } from "../../sim/wave/schedule";
import { presetWave } from "../../sim/scripting/preset";
import { play } from "../../sim/scripting/sweep";
import { HENKE_MAINSTACK } from "../../sim/scripting/module/tiles";
import { sameTile } from "../../sim/tile";
import { preset } from "../catalog";

const options = { ...presetWave(preset("No X", 8)), depth: 1, attackersPotted: true };

describe("W8 No X", () => {
  it("lets a ws s second runner reach the Henke mainstack as the defender drops it", () => {
    let reached = false;
    play(options, "wswsss s s s s s s".split(" "), (game) => {
      if (game.ticks === waveTick(17.4)) {
        reached = sameTile(game.runners.list.find(({ id }) => id === 2)!.position, HENKE_MAINSTACK);
      }
    });
    expect(reached).toBe(true);
  });
});

describe("W8 X", () => {
  const xOptions = { ...presetWave(preset("X", 8)), depth: 1, attackersPotted: true };

  it.each(["ws e s s s s s", "ss ew s e s s s"])("kills every runner by 67.8 on %s, as in the recordings", (moves) => {
    const { deathTicks } = play(xOptions, moves.split(" "));
    expect(deathTicks.every((tick) => tick !== null && tick <= waveTick(67.8))).toBe(true);
  });

  it("has the main study Nuff's in the 3x code for a 24s on the healer, so the 30s eats in the first call", () => {
    const threeX = { ...presetWave(preset("X", 8), { params: { healer: { threeX: true } } }), depth: 1, seed: 3 };
    let thirtyFed: number | null = null;
    const { notes } = play({ ...threeX, attackersPotted: true }, [], (game) => {
      const thirty = game.healers.list.find(({ id }) => id === 5);
      if (thirtyFed === null && thirty !== undefined && thirty.foodsEaten > 0) {
        thirtyFed = game.ticks;
      }
    });
    expect(notes.map(({ label }) => label)).toContain("studied Nuff's");
    expect(thirtyFed).toBe(waveTick(30.6));
  });
});
