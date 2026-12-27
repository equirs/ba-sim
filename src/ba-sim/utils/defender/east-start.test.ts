import { describe, expect, it } from "vitest";
import { preset } from "../../../strategies/catalog";
import { tile } from "../../../sim/tile";
import { presetWave } from "../../../scripting/preset";
import { play } from "../../../scripting/run/sweep";
import { waveTick } from "../../core/time";

const EAST_STARTS = [
  ["54s", 5],
  ["Reg", 7],
  ["No X", 8],
  ["Standard", 9],
] as const;

describe("eastStart", () => {
  it.each(EAST_STARTS)("drops safety food and hides in the cubby for the 12s spawn on %s, wave %i", (name, wave) => {
    const options = { ...presetWave(preset(name, wave)), depth: 1, attackersPotted: true, maxTicks: waveTick(12) };
    let hidden = false;
    play({ ...options, seed: 1 }, [], (game) => {
      if (game.ticks !== waveTick(12)) {
        return;
      }
      hidden = true;
      expect(game.defender.position).toEqual(tile(42, 31));
      expect(game.ground.at(tile(43, 29))).toHaveLength(1);
    });
    expect(hidden).toBe(true);
  });
});
