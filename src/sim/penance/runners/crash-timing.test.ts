import { describe, expect, it } from "vitest";
import { EAST_TRAP } from "../../arena-layout";
import type { Game } from "../../game";
import type { GroundItem } from "../../items/ground-items";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";
import { Runner } from "./runner";
import { setTimers } from "./test-timers";

// when food disappears, by the runner's Npc Int and core timer after that tick, in the order they come up
const MOMENTS = [0, 1].flatMap((npcInt) => [0, 1, 2, 3, 4].map((coreTimer) => `n${npcInt} c${coreTimer}`));
const momentOf = ({ timers }: Runner) => `n${timers.npcInt} c${timers.coreTimer}`;
// the last tick before a runner can hunt again
const BEFORE_HUNTING = { npcInt: 1, coreTimer: 4 };

// The crash tables, by how the food disappeared and when. `shortened` maps moments to the fewer tiles a hard crash's
// free movement then covers.
type Removal = "player picks it up" | "lower ID runner eats it" | "higher ID runner eats it" | "runner eats it";
interface Table {
  readonly multi: string[];
  readonly soft: string[];
  readonly hard: string[];
  readonly shortened: Record<string, number>;
}
const GUIDE: Record<Removal, Table> = {
  "player picks it up": {
    multi: ["n0 c1"],
    soft: ["n0 c4", "n1 c0", "n1 c1", "n1 c2"],
    hard: ["n1 c3", "n1 c4", "n0 c0", "n0 c2", "n0 c3"],
    shortened: { "n0 c3": 4 },
  },
  "lower ID runner eats it": {
    multi: ["n0 c3"],
    soft: ["n1 c1", "n1 c2", "n1 c3", "n1 c4"],
    hard: ["n0 c0", "n0 c1", "n0 c2", "n0 c4", "n1 c0"],
    shortened: { "n1 c0": 4 },
  },
  "higher ID runner eats it": {
    multi: ["n0 c2"],
    soft: ["n1 c0", "n1 c1", "n1 c2", "n1 c3"],
    hard: ["n1 c4", "n0 c0", "n0 c1", "n0 c3", "n0 c4"],
    shortened: { "n0 c4": 4 },
  },
  // a runner notices the food disappearing the tick after it eats, so "n0 c4" makes it pause on "n1 c0", as when
  // another runner's eat is noticed then
  "runner eats it": {
    multi: ["n0 c2"],
    soft: ["n1 c1", "n1 c2", "n1 c3"],
    hard: ["n1 c4", "n0 c0", "n0 c1", "n0 c3", "n0 c4", "n1 c0"],
    shortened: { "n0 c4": 4, "n1 c0": 3 },
  },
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

/** Plays a runner walking to food that disappears at the given moment, and classifies what it does next. */
function crash(removal: Removal, moment: string): Outcome {
  const { game, input } = testGame();
  // no wave spawns, so only the runners placed here act
  game.runners.killed = game.runners.counts.total;
  game.defender.position = removal === "player picks it up" ? FOOD : tile(30, 44);
  const food = place(game, FOOD);
  // targeted food last, so it searches again on "n0 c3"; free movements go west, clear of the cannon
  const runner = new Runner(5, RUNNER_START, 5, "wwww");
  setTimers(runner, BEFORE_HUNTING);
  runner.target = food;
  runner.destination = FOOD;
  game.runners.add(runner);
  let other: GroundItem | null = null;
  const placeOther = () => {
    other = place(game, tile(runner.position.x, runner.position.y + 2));
  };
  const tickUntilMoment = (at: string) => {
    while (momentOf(runner) !== at) {
      game.tick();
    }
  };

  // each removal lands at the given moment, and food to retarget to appears before the runner can notice
  const before = MOMENTS.at(MOMENTS.indexOf(moment) - 1)!;
  if (removal === "player picks it up") {
    tickUntilMoment(moment);
    input.push({ type: "interact", target: { kind: "ground-item", tile: FOOD, item: "tofu" } });
    game.tick();
    placeOther();
  } else if (removal === "runner eats it") {
    tickUntilMoment(before);
    runner.position = FOOD;
    game.tick();
    placeOther();
  } else {
    tickUntilMoment(before);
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
      // a retarget on the first tick after the food went is a multi
      return { kind: xs.length === 2 ? "multi" : "soft" };
    }
    if (runner.destination.x < runner.position.x || runner.destination.x < xs.at(-2)!) {
      // a free movement west: count its tiles before the next hunt state
      const startX = xs.at(-2)!;
      while (momentOf(runner) !== "n1 c4") {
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
        for (const moment of table[kind]) {
          it(`on ${moment} gives a ${kind === "multi" ? "multi" : `${kind} crash`}`, () => {
            const outcome = crash(removal, moment);
            expect(outcome.kind).toBe(kind);
            if (kind === "hard") {
              expect(outcome.freeTiles).toBe(table.shortened[moment] ?? 5);
            }
          });
        }
      }
    });
  }
});

describe("runners eating bad food, as in the comprehensive defender guide", () => {
  // Npc Int is 0 on ticks 1 to 5, then 1 on ticks 6 to 10
  function freeMovementAfterBadFood(eatTick: number) {
    const { game } = testGame();
    game.runners.killed = game.runners.counts.total;
    const runner = new Runner(5, FOOD, 5, "wwww");
    setTimers(runner, BEFORE_HUNTING);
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
    return game.ticks;
  }

  for (const eatTick of [1, 2, 3, 4, 5]) {
    it(`eaten on tick ${eatTick}, on Npc Int 0, starts a free movement on tick 16`, () => {
      expect(freeMovementAfterBadFood(eatTick)).toBe(16);
    });
  }

  for (const eatTick of [6, 7, 8, 9, 10]) {
    it(`eaten on tick ${eatTick}, on Npc Int 1, starts a free movement on tick 21`, () => {
      expect(freeMovementAfterBadFood(eatTick)).toBe(21);
    });
  }
});

describe("runners eating good food as their free movement is due", () => {
  function eatAsMovementIsDue(at: Tile): Runner {
    const { game } = testGame();
    game.runners.killed = game.runners.counts.total;
    const runner = new Runner(5, at, 5, "wwww");
    setTimers(runner, { npcInt: 0, coreTimer: 4 });
    game.runners.add(runner);
    const food = place(game, at);
    runner.target = food;
    runner.destination = at;
    game.tick();
    expect(runner.speech).toEqual({ text: "Chomp, chomp.", tick: 1 });
    return runner;
  }

  it("hard crashes into a free movement away from the trap", () => {
    expect(eatAsMovementIsDue(FOOD).freeMovements).toEqual(["west"]);
  });

  it("rolls no free movement when the food kills it next to the trap", () => {
    const runner = eatAsMovementIsDue(tile(EAST_TRAP.x - 1, EAST_TRAP.y));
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
