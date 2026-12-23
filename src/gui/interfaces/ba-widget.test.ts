import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { waveText } from "./ba-widget";

describe("the role interface's wave line", () => {
  it("shows the wave time only with the timer on", () => {
    const { game } = testGame();
    game.tick();
    const { wave } = game.options;
    expect(waveText(game, true)).toBe(`Wave ${wave} / 0.6`);
    expect(waveText(game, false)).toBe(`Wave ${wave}`);
  });
});
