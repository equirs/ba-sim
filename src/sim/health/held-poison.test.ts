import { describe, expect, it } from "vitest";
import { pushStall } from "../../scripting/api/test-stalls";
import { InputQueue } from "../controller";
import { hurtPlayer } from "./hurt-player";
import { testGame } from "../test-game";
import { tile } from "../tile";
import { HEALER_POISON, HIT_INTERVAL } from "./poison";

// a poisoned scroller, whose first hit is due on tick 31
function poisonedMain() {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(tile(30, 30), "attacker", input, { scroller: true });
  player.health.poison.poison(HEALER_POISON, 0);
  const runTo = (tick: number) => {
    while (game.ticks < tick) {
      game.tick();
    }
  };
  const poisonedOn = () => player.health.hits.filter(({ style }) => style === "poison").map(({ tick }) => tick);
  // a cape that ends 5 ticks later
  const stallOn = (tick: number) => {
    runTo(tick - 1);
    pushStall(input, player, "magic-cape");
    game.tick();
  };
  return { game, player, runTo, stallOn, poisonedOn };
}

describe("a poison hit due during a stall", () => {
  it("lands the tick after the stall ends, and delays the next one", () => {
    const { runTo, stallOn, poisonedOn } = poisonedMain();
    stallOn(30);
    runTo(70);
    expect(poisonedOn()).toEqual([36, 36 + HIT_INTERVAL]);
  });

  it("lands as a stall that starts on the same tick ends, and doesn't delay the next one", () => {
    const { runTo, stallOn, poisonedOn } = poisonedMain();
    stallOn(31);
    runTo(70);
    expect(poisonedOn()).toEqual([36, 31 + HIT_INTERVAL]);
  });
});

describe("other hits during a stall", () => {
  it("land together on the tick it ends, and close the interfaces opened by then", () => {
    const { game, player, runTo, stallOn } = poisonedMain();
    stallOn(10);
    game.schedule.clickPrayer(true);
    hurtPlayer(game, player, { amount: 1, landsOn: 11, style: "damage" });
    hurtPlayer(game, player, { amount: 2, landsOn: 12, style: "damage" });
    runTo(20);
    expect(player.health.hits.map(({ tick, amount }) => [tick, amount])).toEqual([
      [15, 1],
      [15, 2],
    ]);
    expect(game.schedule.interfaces.open).toBeNull();
  });
});

describe("a poison hit due with an interface open", () => {
  it("lands the tick after the interface closes, and the next one comes 30 ticks later", () => {
    const { game, runTo, poisonedOn } = poisonedMain();
    runTo(25);
    game.schedule.clickPrayer(false);
    runTo(40);
    expect(poisonedOn()).toEqual([]);
    expect(game.schedule.interfaces.open).not.toBeNull();
    game.schedule.interfaces.close();
    runTo(41);
    // closed after tick 40 ended, so tick 41 is the first with it closed
    expect(poisonedOn()).toEqual([]);
    runTo(42 + HIT_INTERVAL);
    expect(poisonedOn()).toEqual([42, 42 + HIT_INTERVAL]);
  });

  it("lands the tick after a call change closes the interface", () => {
    const { game, runTo, poisonedOn } = poisonedMain();
    runTo(25);
    game.schedule.clickPrayer(false);
    runTo(60);
    expect(poisonedOn()).toEqual([51]);
  });

  it("isn't delayed by an interface that closed before it came due", () => {
    const { game, runTo, poisonedOn } = poisonedMain();
    runTo(20);
    game.schedule.clickPrayer(false);
    runTo(25);
    game.schedule.interfaces.close();
    runTo(40);
    expect(poisonedOn()).toEqual([31]);
  });
});
