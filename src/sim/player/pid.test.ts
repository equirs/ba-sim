import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game, Participant } from "../game";
import type { PidOrder } from "./pid";
import { PlayerTurns } from "./pid";
import { SeededRolls } from "../rolls/seeded-rolls";
import { FIRST_CALL_CHANGE } from "../wave/schedule";
import { testGame } from "../test-game";
import { tile } from "../tile";
import { waveTick } from "../../ba-sim/core/time";

const WRONG_FOOD = "<col=ef1020>That's the wrong type of poisoned food to use! Penalty!</col>";

// a standing healer player next to a healer, on the tick before the call changes by default
function atCallChange(pidOrder: PidOrder, tick = FIRST_CALL_CHANGE - 1) {
  const { game } = testGame({ pidOrder, healerControl: { all: { roam: "stay", prefer: ["healer"] } } });
  game.defender.position = tile(16, 16);
  game.addPlayer(tile(17, 16), "attacker", new InputQueue(), { scroller: true });
  const input = new InputQueue();
  const player = game.addPlayer(tile(43, 44), "healer", input);
  while (game.ticks < tick) {
    game.tick();
  }
  const target = game.healers.list[0]!;
  target.position = tile(42, 39);
  target.previousPosition = target.position;
  target.destination = target.position;
  target.lastSprayed = "runner";
  target.nextSearchOn = Infinity;
  player.position = tile(43, 39);
  return { game, player, input, target };
}

// lands the food on the tick the call changes, and returns the hitpoints it cost apart from poison
function feedOnCallChange(game: Game, { player, target }: ReturnType<typeof atCallChange>, food: Game["poisonCall"]) {
  player.inventory.add(food);
  player.interaction = { kind: "healer", id: target.id, food };
  const before = target.hitpoints;
  const oldCall = game.poisonCall;
  game.tick();
  expect(game.poisonCall).not.toBe(oldCall);
  expect(player.inventory.count(food)).toBe(0);
  return before - target.hitpoints;
}

describe("the scroller's turn on a call change", () => {
  it("counts first call food when the healer acts before the scroller", () => {
    const seat = atCallChange("scroller-last");
    expect(feedOnCallChange(seat.game, seat, seat.game.poisonCall)).toBeGreaterThan(0);
    expect(seat.game.messages.map(({ text }) => text)).not.toContain(WRONG_FOOD);
  });

  it("counts first call food as wrong when the scroller acts first", () => {
    const seat = atCallChange("scroller-first");
    expect(feedOnCallChange(seat.game, seat, seat.game.poisonCall)).toBe(0);
    expect(seat.game.messages.at(-1)!.text).toBe(WRONG_FOOD);
  });

  it.each([
    { clickTime: 29.4, pidOrder: "scroller-first", ate: true },
    { clickTime: 29.4, pidOrder: "scroller-last", ate: true },
    { clickTime: 30.0, pidOrder: "scroller-first", ate: false },
    { clickTime: 30.0, pidOrder: "scroller-last", ate: true },
  ] as const)("counts first call food after a step, clicked at $clickTime $pidOrder: $ate", (sample) => {
    const { game, player, input, target } = atCallChange(sample.pidOrder, waveTick(sample.clickTime));
    player.position = tile(43, 41);
    const food = game.poisonCall;
    player.inventory.add(food);
    input.push({ type: "interact", target: { kind: "healer", id: target.id, food } });
    game.tick();
    expect(player.inventory.count(food)).toBe(1);
    // the arrive delay ends
    game.tick();
    expect(player.inventory.count(food)).toBe(0);
    expect(target.foodsEaten).toBe(sample.ate ? 1 : 0);
  });

  it("changes the call by the end of the tick either way", () => {
    const calls = (["scroller-first", "scroller-last"] as const).map((order) => {
      const { game } = atCallChange(order);
      game.tick();
      return game.poisonCall;
    });
    expect(calls[0]).toBe(calls[1]);
  });
});

describe("defender food around a call change", () => {
  // clicks the drop at the time, which applies a tick later, and returns whether the food counts as good
  function clickDropAt(clickTick: number, pidOrder: PidOrder, food: "tofu" | "worms"): boolean {
    const { game, input } = testGame({ pidOrder, forcedCalls: { defender: ["tofu", "worms"] } });
    game.addPlayer(tile(17, 16), "attacker", new InputQueue(), { scroller: true });
    while (game.ticks < clickTick) {
      game.tick();
    }
    const { defender } = game;
    defender.inventory.add(food);
    input.push({ type: "drop", slot: defender.inventory.slots.indexOf(food) });
    game.tick();
    return game.ground.at(defender.position)[0]!.good;
  }

  it.each([
    { pidOrder: "scroller-last", time: 30.6, first: true },
    { pidOrder: "scroller-first", time: 30.6, first: false },
    { pidOrder: "scroller-last", time: 31.2, first: false },
  ] as const)("counts food clicked at $time with $pidOrder for the first call: $first", ({ pidOrder, time, first }) => {
    expect(clickDropAt(waveTick(time), pidOrder, "tofu")).toBe(first);
    expect(clickDropAt(waveTick(time), pidOrder, "worms")).toBe(!first);
  });
});

describe("spawn checks on the scroller's turn", () => {
  it("spawns on the same tick in either order", () => {
    const spawnTick = (pidOrder: PidOrder) => {
      const { game } = testGame({ pidOrder });
      game.addPlayer(tile(17, 16), "attacker", new InputQueue(), { scroller: true });
      while (game.healers.list.length === 0) {
        game.tick();
      }
      return game.ticks;
    };
    expect(spawnTick("scroller-last")).toBe(spawnTick("scroller-first"));
  });

  it("runs without a scroller at the start of the first player's turn", () => {
    const { game } = testGame({ pidOrder: "scroller-last" });
    while (game.ticks < FIRST_CALL_CHANGE - 1) {
      game.tick();
    }
    const oldCall = game.poisonCall;
    game.tick();
    expect(game.poisonCall).not.toBe(oldCall);
  });
});

describe("PlayerTurns", () => {
  function team(): Participant[] {
    const { game } = testGame();
    game.addPlayer(tile(17, 16), "attacker", new InputQueue(), { scroller: true });
    game.addPlayer(tile(18, 16), "healer", new InputQueue());
    return game.participants;
  }

  it("forces the scroller to either end, keeping the others in order", () => {
    const [scroller, healer, defender] = team() as [Participant, Participant, Participant];
    const participants = [defender, scroller, healer];
    expect(new PlayerTurns("scroller-first", new SeededRolls(1)).sorted(participants, 1)).toEqual([
      scroller,
      defender,
      healer,
    ]);
    expect(new PlayerTurns("scroller-last", new SeededRolls(1)).sorted(participants, 1)).toEqual([
      defender,
      healer,
      scroller,
    ]);
  });

  it("rolls the healer ahead of the scroller about half the time", () => {
    const seeds = 400;
    let healerFirst = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const participants = team();
      const turns = new PlayerTurns("rolled", new SeededRolls(seed)).sorted(participants, FIRST_CALL_CHANGE);
      if (turns.findIndex(({ role }) => role === "healer") < turns.findIndex(({ scroller }) => scroller)) {
        healerFirst++;
      }
    }
    expect(healerFirst / seeds).toBeGreaterThan(0.4);
    expect(healerFirst / seeds).toBeLessThan(0.6);
  });

  it("rolls new PIDs during a long wave", () => {
    const participants = team();
    const turns = new PlayerTurns("rolled", new SeededRolls(5));
    const orders = new Set<string>();
    for (let tick = 1; tick <= 600; tick++) {
      orders.add(
        turns
          .sorted(participants, tick)
          .map(({ role }) => role)
          .join(),
      );
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});
