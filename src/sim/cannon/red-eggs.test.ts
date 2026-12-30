import { beforeEach, describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { Runner } from "../penance/runners/runner";
import type { Player } from "../player/player";
import { testGame } from "../test-game";
import { tile, type Tile } from "../tile";
import { searchOrder } from "./egg-targets";

const LAUNCHER = tile(40, 34);
const LAUNCHER_TILE = tile(40, 33);

let game: Game;
let shooter: Player;

beforeEach(() => {
  game = testGame().game;
  shooter = game.addPlayer(LAUNCHER_TILE, "attacker", new InputQueue());
  game.cannon.load("red", 5);
  game.cannon.load("green", 5);
  game.tick();
});

function addRunner(at: Tile): Runner {
  const runner = new Runner(game.runners.list.length + 1, at, 5);
  game.runners.add(runner);
  return runner;
}

/** Hits a runner that is walking south with reds that land together, and returns it with its tile before the hit. */
function hitWalkingRunner(reds: number, hitpoints = 5): { runner: Runner; from: Tile } {
  const runner = addRunner(tile(44, 36));
  runner.hitpoints = hitpoints;
  for (let i = 0; i < reds; i++) {
    game.cannon.fire(game, { by: shooter, from: LAUNCHER, color: "red", at: "runner" });
  }
  const { landsOn } = game.cannon.hitsOn(runner)[0]!;
  while (game.ticks < landsOn - 1) {
    game.tick();
  }
  const from = runner.position;
  runner.destination = tile(from.x, from.y - 5);
  game.tick();
  return { runner, from };
}

const southOf = ({ x, y }: Tile) => tile(x, y - 1);

const amounts = (runner: Runner) => runner.hits.map(({ amount }) => amount);

describe("the order of a red egg's splash", () => {
  it("goes through east zones first, then north ones, like a runner's food search", () => {
    const [southwest, northwest, southeast, northeast] = [tile(39, 39), tile(39, 40), tile(40, 39), tile(40, 40)].map(
      addRunner,
    );
    expect(searchOrder(game, game.runners.list)).toEqual([northeast, southeast, northwest, southwest]);
  });
});

describe("red eggs that kill a runner", () => {
  it.each([
    { reds: 1, hitpoints: 3, splats: [3] },
    { reds: 2, hitpoints: 5, splats: [3, 2] },
  ])("let it take one more step after $reds landing together", ({ reds, hitpoints, splats }) => {
    const { runner, from } = hitWalkingRunner(reds, hitpoints);
    expect(amounts(runner)).toEqual(splats);
    expect(runner.position).toEqual(southOf(from));
    expect(runner.diedOn).toBeNull();
    const hitOn = game.ticks;
    game.tick();
    expect(runner).toMatchObject({ position: southOf(from), diedOn: hitOn + 1, animatesOn: hitOn + 3, speech: null });
  });

  it("delay the death a tick after a single red on one that stands still", () => {
    const runner = addRunner(tile(44, 36));
    runner.ticksStandingStill = 10;
    runner.takeHit(5, game.ticks + 1, { style: "damage", by: shooter });
    expect(runner.actsBeforeDeath(game.ticks + 1)).toBe(true);
    expect(runner.actsBeforeDeath(game.ticks + 2)).toBe(false);
  });

  it("stop it at once when a third lands with them", () => {
    const { runner, from } = hitWalkingRunner(3);
    expect(amounts(runner)).toEqual([3, 2, 0]);
    expect(runner).toMatchObject({ position: from, diedOn: game.ticks });
  });
});
