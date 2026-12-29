import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { waveTick } from "./schedule";
import type { StallName } from "./stalls";
import { testGame } from "../test-game";
import { pushStall } from "../../scripting/api/test-stalls";
import { tile, type Tile } from "../tile";

const MAIN_START = tile(24, 46);
// 3 running ticks east of the main's start
const WALK_TARGET = tile(30, 46);

function tickTo(game: Game, tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

interface MainOptions {
  readonly scroller?: boolean;
  readonly walkingTo?: Tile;
}

// returns the tick the call first changes after a stall clicked at 30.0, which applies on tick 51
function firstCallChangeAfter(stall: StallName, { scroller = true, walkingTo }: MainOptions = {}): number {
  const { game } = testGame();
  const input = new InputQueue();
  const main = game.addPlayer(MAIN_START, "attacker", input, { scroller });
  tickTo(game, waveTick(30.0) - 1);
  if (walkingTo !== undefined) {
    input.push({ type: "walk", target: walkingTo });
  }
  game.tick();
  pushStall(input, main, stall);
  const first = game.call;
  while (game.call === first) {
    game.tick();
  }
  return game.ticks;
}

describe("stalls", () => {
  it("hold the first call until 39.0 with a Herblore cape clicked at 30.0", () => {
    expect(firstCallChangeAfter("herblore-cape")).toBe(waveTick(39.0));
  });

  it("don't delay the call when the player isn't the scroller", () => {
    expect(firstCallChangeAfter("herblore-cape", { scroller: false })).toBe(waveTick(30.6));
  });

  it("last a tick longer for a cape emote started while moving", () => {
    expect(firstCallChangeAfter("herblore-cape", { walkingTo: WALK_TARGET })).toBe(waveTick(39.6));
  });

  it("stop the player unless the stall keeps their destination", () => {
    const positionsAfter = (stall: StallName) => {
      const { game } = testGame();
      const input = new InputQueue();
      const main = game.addPlayer(MAIN_START, "attacker", input);
      input.push({ type: "walk", target: WALK_TARGET });
      game.tick();
      pushStall(input, main, stall);
      game.tick();
      const next = main.position;
      tickTo(game, 20);
      return [next, main.position];
    };
    expect(positionsAfter("herblore-cape")).toEqual([tile(26, 46), tile(26, 46)]);
    expect(positionsAfter("commorb")).toEqual([tile(26, 46), tile(26, 46)]);
    expect(positionsAfter("mind-shield")).toEqual([tile(28, 46), WALK_TARGET]);
    expect(positionsAfter("nuffs-study")).toEqual([tile(28, 46), WALK_TARGET]);
  });

  it("drop clicks during the stall, unlike the zombie hand emote", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const main = game.addPlayer(MAIN_START, "attacker", input);
    pushStall(input, main, "herblore-cape");
    game.tick();
    input.push({ type: "walk", target: WALK_TARGET });
    tickTo(game, 20);
    expect(main.position).toEqual(MAIN_START);
  });

  it("free the player once the ticks after the click are over", () => {
    // a max cape clicked on tick 1 drops clicks on ticks 2 to 9
    const firstWalkingTick = (walkFrom: number) => {
      const { game } = testGame();
      const input = new InputQueue();
      const main = game.addPlayer(MAIN_START, "attacker", input);
      tickTo(game, 1);
      pushStall(input, main, "max-cape");
      while (main.position === MAIN_START || game.ticks < walkFrom) {
        if (game.ticks >= walkFrom && main.destination === null) {
          input.push({ type: "walk", target: WALK_TARGET });
        }
        game.tick();
        if (game.ticks > 30) {
          return null;
        }
      }
      return game.ticks;
    };
    expect(firstWalkingTick(9)).toBe(11);
    expect(firstWalkingTick(10)).toBe(11);
  });
});
