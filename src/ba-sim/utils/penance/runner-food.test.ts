import { describe, expect, it } from "vitest";
import type { PlayerApi, RunnerView, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { DISTRACTION_FOOD, HENKE_MAINSTACK, NORTH_EAST_OF_TRAP, NORTH_OF_TRAP } from "../../tiles";
import { expectFood, goesForFood, runnerFood, runnerHeading } from "./runner-food";

const teammate = () => ({ game: { isWalkable: () => true, blocksPenance: () => false } }) as unknown as PlayerApi;

// a runner that walked over the tiles toward food the player can't see
function walking(...trail: Tile[]): RunnerView {
  return { target: null, destination: null, position: trail.at(-1)!, trail } as unknown as RunnerView;
}

describe("a runner's food, as a teammate guesses it", () => {
  it("is the expected tile that its steps go toward", () => {
    const p = teammate();
    expectFood(p, [NORTH_OF_TRAP, HENKE_MAINSTACK]);
    expect(runnerFood(p, walking(tile(40, 40), tile(41, 39)))).toEqual(NORTH_OF_TRAP);
    expect(runnerFood(p, walking(tile(40, 46), tile(39, 45)))).toEqual(HENKE_MAINSTACK);
  });

  it("is the likelier of two tiles until a step rules it out", () => {
    const p = teammate();
    expectFood(p, [NORTH_OF_TRAP, DISTRACTION_FOOD]);
    const steps = [tile(38, 40), tile(39, 39), tile(40, 38)];
    expect(runnerFood(p, walking(...steps))).toEqual(NORTH_OF_TRAP);
    expect(runnerFood(p, walking(...steps, tile(41, 38)))).toEqual(DISTRACTION_FOOD);
  });

  it("still fits after a bump that holds back part of a step", () => {
    const p = teammate();
    expectFood(p, [NORTH_OF_TRAP]);
    expect(runnerFood(p, walking(tile(40, 40), tile(41, 39), tile(42, 39)))).toEqual(NORTH_OF_TRAP);
  });

  it("is trap food if the script expects nothing else", () => {
    expect(runnerFood(teammate(), walking(tile(40, 40), tile(41, 39)))).toEqual(NORTH_OF_TRAP);
  });

  it("is unknown if no expected tile fits, and the runner keeps going the same way", () => {
    const runner = walking(tile(30, 30), tile(29, 30));
    expect(runnerFood(teammate(), runner)).toBeNull();
    expect(goesForFood(runner)).toBe(true);
    expect(runnerHeading(teammate(), runner)).toEqual(tile(14, 30));
  });
});

describe("a runner's food, as the defender sees it", () => {
  it("is the food it targets, wherever the script expects it", () => {
    const target = { kind: "tofu", tile: NORTH_EAST_OF_TRAP };
    const runner = { target, destination: NORTH_EAST_OF_TRAP, position: tile(40, 40), trail: [] };
    expect(runnerFood(teammate(), runner as unknown as RunnerView)).toEqual(NORTH_EAST_OF_TRAP);
  });
});
