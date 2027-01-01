import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import { waveTick } from "./schedule";
import { testGame } from "../test-game";
import { pushStall } from "../../scripting/api/test-stalls";
import { tile } from "../tile";

const PRAYER = { type: "prayer", prayer: "Smite" } as const;
const WALK = { type: "walk", target: tile(30, 46) } as const;
const MAIN_START = tile(24, 46);

function tickTo(game: Game, tick: number): void {
  while (game.ticks < tick) {
    game.tick();
  }
}

interface CapeClicks {
  readonly prayerOn?: number;
  readonly breakOn?: number;
  readonly walkOn?: number;
}

// returns the tick of the spawn check due at 24.0, after a Herblore cape clicked at 18.0 holds it through 26.4
function spawnCheckAfterCape(clicks: CapeClicks) {
  const { game } = testGame();
  const input = new InputQueue();
  const main = game.addPlayer(MAIN_START, "attacker", input, { scroller: true });
  tickTo(game, waveTick(18.0));
  pushStall(input, main, "herblore-cape");
  while (game.ticks < waveTick(32.4)) {
    if (game.ticks === clicks.prayerOn) {
      input.push(PRAYER);
    }
    if (game.ticks === clicks.walkOn) {
      input.push(WALK);
    }
    game.tick();
    if (game.ticks === clicks.breakOn) {
      game.schedule.interfaces.queueBreak("hit", game.ticks);
    }
  }
  // the next check is 10 ticks after the one held
  return game.schedule.nextSpawnCheck - 10;
}

describe("prayer interface", () => {
  it("holds spawn checks until the scroller closes it, without freezing them", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const main = game.addPlayer(MAIN_START, "attacker", input, { scroller: true });
    tickTo(game, 5);
    input.push(PRAYER);
    tickTo(game, 15);
    expect(game.runners.list).toEqual([]);
    input.push(WALK);
    game.tick();
    expect(game.runners.list).not.toEqual([]);
    game.tick();
    expect(main.position).not.toEqual(MAIN_START);
  });

  it("breaks on a call change", () => {
    const { game } = testGame();
    const input = new InputQueue();
    game.addPlayer(MAIN_START, "attacker", input, { scroller: true });
    tickTo(game, waveTick(30.0));
    input.push(PRAYER);
    const first = game.call;
    game.tick();
    expect(game.call).not.toBe(first);
    expect(game.schedule.interfaces.open).toBeNull();
  });

  it("queues behind a cape and opens as it ends, holding the check until a walk closes it", () => {
    expect(spawnCheckAfterCape({})).toBe(waveTick(27.0));
    expect(spawnCheckAfterCape({ prayerOn: waveTick(21.0), walkOn: waveTick(27.6) })).toBe(waveTick(28.2));
  });

  it("holds the check when it lands while the main is frozen, which lasts through the check", () => {
    expect(spawnCheckAfterCape({ prayerOn: waveTick(26.4), walkOn: waveTick(27.6) })).toBe(waveTick(28.2));
    expect(spawnCheckAfterCape({ prayerOn: waveTick(27.0), walkOn: waveTick(27.6) })).toBe(waveTick(27.0));
  });

  it("leaves the queue when something breaks an interface", () => {
    const broken = { prayerOn: waveTick(21.0), breakOn: waveTick(24.0), walkOn: waveTick(27.6) };
    expect(spawnCheckAfterCape(broken)).toBe(waveTick(27.0));
    const requeued = { ...broken, prayerOn: waveTick(25.2) };
    expect(spawnCheckAfterCape(requeued)).toBe(waveTick(28.2));
  });

  it("outlasts the call change a cape held only if clicked after it came due", () => {
    const openAfterCape = (prayerAt: number) => {
      const { game } = testGame();
      const input = new InputQueue();
      const main = game.addPlayer(MAIN_START, "attacker", input, { scroller: true });
      // a Herblore cape from 27.0 through 34.8 holds the 30.0 check and the 30.6 call change until 35.4
      tickTo(game, waveTick(26.4));
      pushStall(input, main, "herblore-cape");
      tickTo(game, waveTick(prayerAt));
      input.push(PRAYER);
      const first = game.call;
      tickTo(game, waveTick(35.4));
      expect(game.call).not.toBe(first);
      return game.schedule.interfaces.open?.kind ?? null;
    };
    expect(openAfterCape(31.2)).toBe("prayer");
    expect(openAfterCape(28.2)).toBeNull();
  });
});
