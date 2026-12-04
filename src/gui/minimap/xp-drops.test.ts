import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { xpDropsOf } from "./xp-drops";

describe("XP drops", () => {
  const withGains = (damages: readonly number[]) => {
    const { game } = testGame();
    const player = game.defender;
    damages.forEach((damage, tick) =>
      game.xpGains.push({ tick: tick * 2, player, damage, skills: ["ranged", "hitpoints"], targets: [] }),
    );
    return { game, player };
  };

  it("drops each skill's gain, stacked 12 cycles apart, with hitpoints rounded down on its running total", () => {
    const { game, player } = withGains([13, 1]);
    expect(xpDropsOf(game, player, false, 141).map(({ start, skill, text }) => [start, skill, text])).toEqual([
      [0, "ranged", "52"],
      [12, "hitpoints", "17"],
      [60, "ranged", "4"],
      [72, "hitpoints", "1"],
    ]);
  });

  it("shows the damage once without an icon, with our setting", () => {
    const { game, player } = withGains([13]);
    expect(xpDropsOf(game, player, true, 141).map(({ skill, text }) => [skill, text])).toEqual([[null, "13"]]);
  });

  it("writes thousands with commas", () => {
    const { game, player } = withGains([300]);
    expect(xpDropsOf(game, player, false, 141)[0]!.text).toBe("1,200");
  });
});
