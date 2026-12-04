import { describe, expect, it } from "vitest";
import type { Game } from "../../game";
import type { GroundItem } from "../../items/ground-items";
import { hasLineOfSight } from "../../map/line-of-sight";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";
import { Runner } from "./runner";
import { searchesNextTick } from "./runner-ai";
import { tryTarget } from "./targeting";

// the runner's zone covers x 32-39, y 32-39; the zone to its north-east covers x 40-47, y 40-47
const RUNNER_AT = tile(36, 36);

function setUp(): { game: Game; runner: Runner } {
  const { game } = testGame();
  game.defender.position = tile(36, 30);
  return { game, runner: new Runner(1, RUNNER_AT, 5) };
}

function drop(game: Game, at: Tile): GroundItem {
  expect(hasLineOfSight(game.map, RUNNER_AT, at)).toBe(true);
  const food: GroundItem = { kind: "tofu", tile: at, good: true };
  game.ground.add(food);
  return food;
}

describe("runner targeting", () => {
  it("prefers the north-east zone over its own zone, even for farther food", () => {
    const { game, runner } = setUp();
    const northEast = drop(game, tile(40, 40));
    drop(game, tile(36, 37));
    tryTarget(game, runner);
    expect(runner.target).toBe(northEast);
  });

  it("searches zones in the order NE, E, N, self, S, NW, W, SW", () => {
    const { game, runner } = setUp();
    // dropped in reverse so newest-first order within a zone can't explain the result
    const expected = [
      tile(31, 31), // south-west
      tile(31, 36), // west
      tile(31, 40), // north-west
      tile(35, 31), // south
      tile(37, 37), // self
      tile(36, 40), // north
      tile(40, 36), // east
      tile(40, 40), // north-east
    ]
      .map((at) => drop(game, at))
      .reverse();
    for (const food of expected) {
      tryTarget(game, runner);
      expect(runner.target).toBe(food);
      game.ground.remove(food);
    }
  });

  it("puts the south-east zone after east and before its own zone", () => {
    const { game } = testGame();
    game.defender.position = tile(36, 30);
    const at = tile(38, 41);
    const runner = new Runner(1, at, 5);
    const place = (t: Tile): GroundItem => {
      expect(hasLineOfSight(game.map, at, t)).toBe(true);
      const food: GroundItem = { kind: "tofu", tile: t, good: true };
      game.ground.add(food);
      return food;
    };
    place(tile(37, 42)); // self
    const southEast = place(tile(41, 38));
    const east = place(tile(41, 42));
    tryTarget(game, runner);
    expect(runner.target).toBe(east);
    game.ground.remove(east);
    tryTarget(game, runner);
    expect(runner.target).toBe(southEast);
  });

  it("targets food out of range when food in range starts the search", () => {
    const { game, runner } = setUp();
    const farNorthEast = drop(game, tile(43, 43));
    drop(game, tile(37, 37));
    tryTarget(game, runner);
    expect(runner.target).toBe(farNorthEast);
  });

  it("picks the newest food within a zone", () => {
    const { game, runner } = setUp();
    drop(game, tile(37, 37));
    const newer = drop(game, tile(38, 38));
    tryTarget(game, runner);
    expect(runner.target).toBe(newer);
  });

  it("targets nothing when all visible food is out of range", () => {
    const { game, runner } = setUp();
    drop(game, tile(43, 43));
    tryTarget(game, runner);
    expect(runner.target).toBeNull();
  });
});

describe("next search", () => {
  // a runner on the cycle tick and movement count, next to the defender so it is rendered
  function runner(cycleTick: number, movementCount: number) {
    const { game } = testGame();
    const at = tile(game.defender.position.x, game.defender.position.y + 1);
    const searching = new Runner(1, at, 5);
    searching.cycleTick = cycleTick;
    searching.movementCount = movementCount;
    return { game, runner: searching };
  }

  it("comes the tick before the cycle tick its movement count searches on", () => {
    const cases: [number, number, boolean][] = [
      [3, 1, true],
      [1, 2, true],
      [4, 2, true],
      [2, 3, true],
      [5, 3, true],
      [3, 2, false],
      [6, 3, false],
      [9, 0, false],
    ];
    for (const [cycleTick, movementCount, searches] of cases) {
      const { game, runner: r } = runner(cycleTick, movementCount);
      expect(searchesNextTick(game, r), `c${cycleTick} m${movementCount}`).toBe(searches);
    }
  });

  it("needs a player within render distance", () => {
    const { game } = testGame();
    const far = new Runner(1, tile(36, 47), 5);
    far.cycleTick = 3;
    far.movementCount = 1;
    expect(searchesNextTick(game, far)).toBe(false);
  });
});
