import { beforeEach, describe, expect, it } from "vitest";
import type { Game } from "../../sim/game";
import type { GroundItem } from "../../sim/items/ground-items";
import { Runner } from "../../sim/penance/runners/runner";
import { setTimers } from "../../sim/penance/runners/test-timers";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { PALETTE } from "../palette";
import { runnerInfoRuns } from "./runner-state";

const FOOD = tile(36, 32);

describe("runner label", () => {
  let game: Game;
  let runner: Runner;

  // a runner 2 tiles from good food, which it eats on tick 13 for a multi
  beforeEach(() => {
    ({ game } = testGame());
    game.ticks = 10;
    runner = new Runner(5, tile(FOOD.x, FOOD.y + 2), 5);
    setTimers(runner, { npcInt: 1, coreTimer: 4 });
    const target: GroundItem = { kind: "tofu", tile: FOOD, good: true };
    game.ground.add(target);
    runner.target = target;
    runner.destination = FOOD;
  });

  const label = (showRunnerState: boolean, showRunnerEatTimes: boolean) =>
    runnerInfoRuns(game, runner, { showRunnerState, showRunnerEatTimes });
  const text = (...shown: Parameters<typeof label>) =>
    label(...shown)
      .map((run) => run.text)
      .join("");

  it("shows the eat time in wave seconds, colored by its crash", () => {
    expect(label(false, true)).toEqual([{ text: "7.8", color: PALETTE.multiTick }]);
  });

  it("shows the timers and the eat time by their own options", () => {
    expect(text(true, false)).toMatch(/^#5 c4 n1 h\d$/);
    expect(text(true, true)).toMatch(/^#5 c4 n1 h\d 7\.8$/);
    expect(label(false, false)).toEqual([]);
  });

  it("shows no eat time without a target", () => {
    runner.target = null;
    expect(label(false, true)).toEqual([]);
  });
});
