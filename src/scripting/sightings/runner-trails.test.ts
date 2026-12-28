import { describe, expect, it } from "vitest";
import type { GroundItem } from "../../sim/items/ground-items";
import { Runner } from "../../sim/penance/runners/runner";
import type { Player } from "../../sim/player/player";
import { testGame } from "../../sim/test-game";
import { tile, type Tile } from "../../sim/tile";
import { RunnerTrails } from "./runner-trails";

const FOOD = tile(45, 35);
const teammate = {} as Player;

// a runner that just found the defender's food, as both players see it
function runnerOnFood() {
  const { game } = testGame();
  const food: GroundItem = { kind: "tofu", tile: FOOD, good: true, dropped: { by: game.defender, on: 0 } };
  const runner = new Runner(1, tile(40, 40), 5);
  const views = [game.defender, teammate].map((viewer) => new RunnerTrails(game, viewer));
  runner.target = food;
  runner.destination = FOOD;
  const step = (to: Tile) => {
    runner.previousPosition = runner.position;
    runner.position = to;
    views.forEach((view) => view.observe([runner]));
    return views.map((view) => view.walkOf(runner));
  };
  return { runner, step };
}

describe("where a runner goes", () => {
  it("shows its food to the defender who dropped it, and only its steps to a teammate", () => {
    const { step } = runnerOnFood();
    step(tile(41, 39));
    const [defenders, teammates] = step(tile(42, 38));
    expect(defenders).toEqual({ target: { kind: "tofu", tile: FOOD }, destination: FOOD, trail: [] });
    const trail = [tile(40, 40), tile(41, 39), tile(42, 38)];
    expect(teammates).toEqual({ target: null, destination: null, trail });
  });

  it("looks like standing still to a teammate until it steps toward the food", () => {
    const { step } = runnerOnFood();
    const [, held] = step(tile(40, 40));
    expect(held).toMatchObject({ target: null, destination: tile(40, 40), trail: [] });
  });

  it("only shows a teammate that it stopped hunting once it moves", () => {
    const { runner, step } = runnerOnFood();
    // as after a search that found the food
    runner.timers.stopHunt();
    const [defenders, held] = step(tile(40, 40));
    expect(defenders).not.toHaveProperty("hunting");
    expect(held).toMatchObject({ hunting: true, huntTimer: 0 });
    runner.target = null;
    const [, lost] = step(tile(40, 40));
    expect(lost).toMatchObject({ target: null, hunting: true, huntTimer: 1 });
    const [, moved] = step(tile(40, 39));
    expect(moved).not.toHaveProperty("hunting");
  });

  it("shows everyone the end of a free movement", () => {
    const { runner, step } = runnerOnFood();
    step(tile(41, 39));
    runner.target = null;
    runner.destination = tile(41, 33);
    const [, free] = step(tile(41, 38));
    expect(free).toEqual({ target: null, destination: tile(41, 33), trail: [] });
  });
});
