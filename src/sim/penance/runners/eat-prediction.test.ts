import { describe, expect, it } from "vitest";
import { EAST_TRAP } from "../../arena-layout";
import type { GroundItem } from "../../items/ground-items";
import { testGame } from "../../test-game";
import { tile, type Tile } from "../../tile";
import { predictEat } from "./eat-prediction";
import { Runner } from "./runner";
import { setTimers } from "./test-timers";

const AWAY_FROM_TRAP = tile(36, 32);
const BY_TRAP = tile(EAST_TRAP.x - 1, EAST_TRAP.y);

// a runner on the timers, walking to food on the tile from some tiles north of it
function walkingTo(
  food: Tile,
  {
    tilesAway,
    npcInt,
    coreTimer,
    good = true,
  }: { tilesAway: number; npcInt: number; coreTimer: number; good?: boolean },
) {
  const { game, input } = testGame();
  game.runners.killed = game.runners.counts.total;
  const runner = new Runner(5, tile(food.x, food.y + tilesAway), 5);
  setTimers(runner, { npcInt, coreTimer });
  const target: GroundItem = { kind: "tofu", tile: food, good };
  game.ground.add(target);
  runner.target = target;
  runner.destination = food;
  game.runners.add(runner);
  return { game, runner, input };
}

describe("eat prediction", () => {
  it("eats the tick after reaching the food, a multi on core timer 2 for food that doesn't kill", () => {
    const { game, runner } = walkingTo(AWAY_FROM_TRAP, { tilesAway: 2, npcInt: 1, coreTimer: 4 });
    expect(predictEat(game, runner)).toEqual({ tick: game.ticks + 3, crash: "multi" });
  });

  it("gives a stack's crash for food that kills at the trap, a multi on core timer 3", () => {
    const { game, runner } = walkingTo(BY_TRAP, { tilesAway: 3, npcInt: 1, coreTimer: 4 });
    expect(predictEat(game, runner)).toEqual({ tick: game.ticks + 4, crash: "multi" });
  });

  it("tells soft from hard crashes", () => {
    const soft = walkingTo(AWAY_FROM_TRAP, { tilesAway: 2, npcInt: 0, coreTimer: 3 });
    expect(predictEat(soft.game, soft.runner)?.crash).toBe("soft");
    const hard = walkingTo(AWAY_FROM_TRAP, { tilesAway: 2, npcInt: 0, coreTimer: 0 });
    expect(predictEat(hard.game, hard.runner)?.crash).toBe("hard");
  });

  it("treats bad food as a hard crash", () => {
    const { game, runner } = walkingTo(BY_TRAP, { tilesAway: 3, npcInt: 1, coreTimer: 4, good: false });
    expect(predictEat(game, runner)?.crash).toBe("hard");
  });

  it("matches the tick the runner eats on", () => {
    const { game, runner } = walkingTo(AWAY_FROM_TRAP, { tilesAway: 4, npcInt: 1, coreTimer: 0 });
    const { tick } = predictEat(game, runner)!;
    while (runner.speech === null) {
      game.tick();
    }
    expect(runner.speech.tick).toBe(tick);
  });

  it("waits for a player on the food to step off", () => {
    const { game, runner, input } = walkingTo(AWAY_FROM_TRAP, { tilesAway: 1, npcInt: 1, coreTimer: 4 });
    game.defender.position = AWAY_FROM_TRAP;
    input.push({ type: "walk", target: tile(AWAY_FROM_TRAP.x, AWAY_FROM_TRAP.y - 1) });
    const blocked = predictEat(game, runner)!;
    expect(blocked).toEqual({ tick: game.ticks + 3, crash: "multi" });
    game.tick();
    expect(runner.position).toEqual(tile(AWAY_FROM_TRAP.x, AWAY_FROM_TRAP.y + 1));
    expect(predictEat(game, runner)).toEqual(blocked);
    while (runner.speech === null) {
      game.tick();
    }
    expect(runner.speech.tick).toBe(blocked.tick);
  });

  it("isn't delayed by a player on the food who can still step off in time", () => {
    const { game, runner } = walkingTo(AWAY_FROM_TRAP, { tilesAway: 3, npcInt: 1, coreTimer: 4 });
    const clear = predictEat(game, runner);
    game.defender.position = AWAY_FROM_TRAP;
    expect(predictEat(game, runner)).toEqual(clear);
  });

  it("predicts nothing without a target", () => {
    const { game } = testGame();
    expect(predictEat(game, new Runner(1, AWAY_FROM_TRAP, 5))).toBeNull();
  });
});
