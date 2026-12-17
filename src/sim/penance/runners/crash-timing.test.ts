import { describe, expect, it } from "vitest";
import { EAST_TRAP } from "../../arena-layout";
import type { Game } from "../../game";
import type { GroundItem } from "../../items/ground-items";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";
import { Runner } from "./runner";

// The crash tables from the comprehensive defender guide ("Eating and crashes"), by how the food disappeared and the
// cycle tick it happened on. `shortened` maps ticks to the fewer tiles a hard crash's free movement then covers.
type Removal = "player picks it up" | "lower ID runner eats it" | "higher ID runner eats it" | "runner eats it";
interface Table {
  readonly multi: number[];
  readonly soft: number[];
  readonly hard: number[];
  readonly shortened: Record<number, number>;
}
const GUIDE: Record<Removal, Table> = {
  "player picks it up": { multi: [2], soft: [5, 6, 7, 8], hard: [9, 10, 1, 3, 4], shortened: { 4: 4 } },
  "lower ID runner eats it": { multi: [4], soft: [7, 8, 9, 10], hard: [1, 2, 3, 5, 6], shortened: { 6: 4 } },
  "higher ID runner eats it": { multi: [3], soft: [6, 7, 8, 9], hard: [10, 1, 2, 4, 5], shortened: { 5: 4 } },
  // the guide gives no tile count for tick 5, but its "notices the food disappearing the tick after it eats" rule
  // makes the runner pause on tick 6, as when another runner's eat is noticed then
  "runner eats it": { multi: [3], soft: [7, 8, 9], hard: [10, 1, 2, 4, 5, 6], shortened: { 5: 4, 6: 3 } },
};

const RUNNER_START = tile(36, 46);
// far enough south that the runner is still walking to it when it disappears
const FOOD = tile(36, 32);

interface Outcome {
  readonly kind: "multi" | "soft" | "hard";
  /** Tiles of the free movement, for a hard crash. */
  readonly freeTiles?: number;
}

function place(game: Game, at: Tile): GroundItem {
  const food: GroundItem = { kind: "tofu", tile: at, good: true };
  game.ground.add(food);
  return food;
}

/** Plays a runner walking to food that disappears on the given cycle tick, and classifies what it does next. */
function crash(removal: Removal, tick: number): Outcome {
  const { game, input } = testGame();
  // no wave spawns, so only the runners placed here act
  game.runners.killed = game.runners.counts.total;
  game.defender.position = removal === "player picks it up" ? FOOD : tile(30, 44);
  const food = place(game, FOOD);
  // targeted food last cycle, so it searches again on cycle tick 4; free movements go west, clear of the cannon
  const runner = new Runner(5, RUNNER_START, 5, "wwww");
  runner.timers.setCycle(10, 0, 0);
  runner.target = food;
  runner.destination = FOOD;
  game.runners.add(runner);
  let other: GroundItem | null = null;
  const placeOther = () => {
    other = place(game, tile(runner.position.x, runner.position.y + 2));
  };
  const tickUntilCycle = (cycleTick: number) => {
    while (runner.cycleTick !== cycleTick) {
      game.tick();
    }
  };

  // each removal lands on the given tick, and food to retarget to appears before the runner can notice
  const before = tick === 1 ? 10 : tick - 1;
  if (removal === "player picks it up") {
    tickUntilCycle(tick);
    input.push({ type: "interact", target: { kind: "ground-item", tile: FOOD, item: "tofu" } });
    game.tick();
    placeOther();
  } else if (removal === "runner eats it") {
    tickUntilCycle(before);
    runner.position = FOOD;
    game.tick();
    placeOther();
  } else {
    tickUntilCycle(before);
    const helper = new Runner(removal === "lower ID runner eats it" ? 1 : 9, FOOD, 5);
    helper.target = food;
    const lower = removal === "lower ID runner eats it";
    game.runners.list = lower ? [helper, runner] : [runner, helper];
    if (lower) {
      placeOther();
    }
    game.tick();
    game.runners.list = [runner];
    if (!lower) {
      placeOther();
    }
  }
  return classify(game, runner, () => other);
}

function classify(game: Game, runner: Runner, other: () => GroundItem | null): Outcome {
  const xs: number[] = [runner.position.x];
  for (let i = 0; i < 30; i++) {
    game.tick();
    xs.push(runner.position.x);
    if (runner.target !== null && runner.target === other()) {
      // a retarget on the first tick after the food went is a multi tick
      return { kind: xs.length === 2 ? "multi" : "soft" };
    }
    if (runner.destination.x < runner.position.x || runner.destination.x < xs.at(-2)!) {
      // a free movement west: count its tiles once the cycle ends
      const startX = xs.at(-2)!;
      while (runner.cycleTick !== 10) {
        game.tick();
      }
      return { kind: "hard", freeTiles: startX - runner.position.x };
    }
  }
  throw new Error("the runner neither retargeted nor moved freely");
}

describe("runner crashes, as in the comprehensive defender guide", () => {
  for (const [removal, table] of Object.entries(GUIDE) as [Removal, Table][]) {
    describe(`when the ${removal}`, () => {
      for (const kind of ["multi", "soft", "hard"] as const) {
        for (const tick of table[kind]) {
          it(`on tick ${tick} gives a ${kind === "multi" ? "multi tick" : `${kind} crash`}`, () => {
            const outcome = crash(removal, tick);
            expect(outcome.kind).toBe(kind);
            if (kind === "hard") {
              expect(outcome.freeTiles).toBe(table.shortened[tick] ?? 5);
            }
          });
        }
      }
    });
  }
});

describe("runners eating bad food, as in the comprehensive defender guide", () => {
  // the cycle a game tick falls in, and its tick within it, for runners whose cycle started with the game
  const cycleOf = (gameTick: number) => ({ cycle: Math.floor((gameTick - 1) / 10), tick: ((gameTick - 1) % 10) + 1 });

  function freeMovementAfterBadFood(eatTick: number) {
    const { game } = testGame();
    game.runners.killed = game.runners.counts.total;
    const runner = new Runner(5, FOOD, 5, "wwww");
    runner.timers.setCycle(10, 0, 0);
    game.runners.add(runner);
    // a runner eats its target on the first tick it stands on it, so the food goes down the tick before
    while (game.ticks < eatTick - 1) {
      game.tick();
    }
    const food: GroundItem = { kind: "tofu", tile: FOOD, good: false };
    game.ground.add(food);
    runner.target = food;
    runner.position = FOOD;
    runner.destination = FOOD;
    game.tick();
    expect(runner.speech).toEqual({ text: "Blughhhh.", tick: eatTick });
    expect(runner.destination).toEqual(tile(FOOD.x, EAST_TRAP.y + 4));
    while (runner.destination.x >= runner.position.x) {
      game.tick();
    }
    return cycleOf(game.ticks);
  }

  for (const eatTick of [1, 2, 3, 4, 5]) {
    it(`eaten on tick ${eatTick} starts a free movement on tick 6 of the next cycle`, () => {
      expect(freeMovementAfterBadFood(eatTick)).toEqual({ cycle: 1, tick: 6 });
    });
  }

  for (const eatTick of [6, 7, 8, 9, 10]) {
    it(`eaten on tick ${eatTick} falls 5 ticks out of step and moves freely on tick 1 a cycle later`, () => {
      expect(freeMovementAfterBadFood(eatTick)).toEqual({ cycle: 2, tick: 1 });
    });
  }
});

describe("runners eating good food on tick 6", () => {
  function eatOnTickSix(at: Tile): Runner {
    const { game } = testGame();
    game.runners.killed = game.runners.counts.total;
    const runner = new Runner(5, at, 5, "wwww");
    runner.timers.setCycle(5, 0, 0);
    game.runners.add(runner);
    const food = place(game, at);
    runner.target = food;
    runner.destination = at;
    game.tick();
    expect(runner.speech).toEqual({ text: "Chomp, chomp.", tick: 1 });
    return runner;
  }

  it("hard crashes into a free movement away from the trap", () => {
    expect(eatOnTickSix(FOOD).freeMovements).toEqual(["west"]);
  });

  it("rolls no free movement when the food kills it next to the trap", () => {
    const runner = eatOnTickSix(tile(EAST_TRAP.x - 1, EAST_TRAP.y));
    expect(runner.dying).toBe(true);
    expect(runner.freeMovements).toEqual([]);
  });
});

describe("picking food off a stack, as in the comprehensive defender guide", () => {
  function runnerOnStack(foodCount: number) {
    const { game, input } = testGame();
    game.runners.killed = game.runners.counts.total;
    game.defender.position = FOOD;
    const stack = Array.from({ length: foodCount }, () => place(game, FOOD));
    const runner = new Runner(5, RUNNER_START, 5);
    runner.target = stack.at(-1)!;
    runner.destination = FOOD;
    game.runners.add(runner);
    return { game, input, runner };
  }
  const take = { type: "interact", target: { kind: "ground-item", tile: FOOD, item: "tofu" } } as const;

  it("leaves the runner's target when taking one food of several", () => {
    const { game, input, runner } = runnerOnStack(3);
    const target = runner.target;
    input.push(take);
    game.tick();
    game.tick();
    expect(runner.target).toBe(target);
  });

  it("crashes the runner when dropping a new food of the same type and picking it back up", () => {
    const { game, input, runner } = runnerOnStack(1);
    game.defender.inventory.add("tofu");
    input.push({ type: "drop", slot: 1 });
    game.tick();
    input.push(take);
    game.tick();
    game.tick();
    expect(runner.target).toBeNull();
  });
});
