import { describe, expect, it } from "vitest";
import type { DefenderApi, RunnerView, Tile } from "../../core/api";
import { tile } from "../../core/tile";
import { DISTRACTION_FOOD, NORTH_OF_TRAP } from "../../tiles";
import { distractionTile } from "./trap-crash";

const ONE_EAST = tile(DISTRACTION_FOOD.x + 1, DISTRACTION_FOOD.y);
const TWO_EAST = tile(DISTRACTION_FOOD.x + 2, DISTRACTION_FOOD.y);

function runner(position: Tile, destination: Tile | null = position, dying = false): RunnerView {
  return { position, destination, dying } as RunnerView;
}

function tileWith(...runners: RunnerView[]): Tile {
  return distractionTile({ game: { runners } } as unknown as DefenderApi);
}

describe("the distraction food's tile", () => {
  it("is the usual one with runners only beside it", () => {
    expect(tileWith(runner(NORTH_OF_TRAP), runner(ONE_EAST), runner(tile(42, 37)))).toEqual(DISTRACTION_FOOD);
  });

  it("moves east of a runner on it", () => {
    expect(tileWith(runner(DISTRACTION_FOOD))).toEqual(ONE_EAST);
    expect(tileWith(runner(DISTRACTION_FOOD), runner(ONE_EAST))).toEqual(TWO_EAST);
  });

  it("moves east if a runner is walking there", () => {
    expect(tileWith(runner(tile(39, 39), DISTRACTION_FOOD))).toEqual(ONE_EAST);
  });

  it("ignores dying runners", () => {
    expect(tileWith(runner(DISTRACTION_FOOD, DISTRACTION_FOOD, true))).toEqual(DISTRACTION_FOOD);
  });
});
