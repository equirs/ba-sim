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
