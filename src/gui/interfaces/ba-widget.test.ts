import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { partnerName, waveText } from "./ba-widget";

describe("the role interface's wave line", () => {
  it("shows the wave time only with the timer on", () => {
    const { game } = testGame();
    game.tick();
    const { wave } = game.options;
    expect(waveText(game, true)).toBe(`Wave ${wave} / 0.6`);
    expect(waveText(game, false)).toBe(`Wave ${wave}`);
  });
});

describe("the role interface's partner line", () => {
  it("names the role whose calls the player hears", () => {
    const roles = ["attacker", "defender", "collector", "healer"] as const;
    expect(roles.map(partnerName)).toEqual(["Collector", "Healer", "Attacker", "Defender"]);
  });
});
