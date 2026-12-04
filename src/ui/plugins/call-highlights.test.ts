import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { ARROW_CALLS } from "../../sim/combat/attack";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { calledItem, calledStyle, highlightCallOption, type CallHighlightOptions } from "./call-highlights";
import { itemOptions } from "../menus/item-options";

const ALL_ON: CallHighlightOptions = {
  highlightCalledFood: true,
  highlightCallOption: true,
  highlightAttackStyle: true,
  callAlwaysVisible: true,
};

// a tick in, after a quick start's first call
const calledGame = () => {
  const { game } = testGame();
  game.tick();
  return game;
};

const withAttacker = () => {
  const game = calledGame();
  const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
  return { game, attacker };
};

describe("attack style highlight", () => {
  it("outlines the arrows and lights the style the attacker hears", () => {
    const { game, attacker } = withAttacker();
    expect(ARROW_CALLS[calledItem(game, attacker, ALL_ON) as keyof typeof ARROW_CALLS]).toBe(game.attackCall);
    expect(calledStyle(game, attacker, ALL_ON)).toBe(game.attackCall);
  });

  it("shows nothing while off, even with the food highlight on", () => {
    const { game, attacker } = withAttacker();
    const off = { ...ALL_ON, highlightAttackStyle: false };
    expect(calledItem(game, attacker, off)).toBeNull();
    expect(calledStyle(game, attacker, off)).toBeNull();
  });

  it("leaves the defender's food highlight alone", () => {
    const game = calledGame();
    expect(calledItem(game, game.defender, { ...ALL_ON, highlightAttackStyle: false })).toBe(game.call);
  });
});

describe("call highlight", () => {
  it("colors only the Tell option of the call the role interface shows", () => {
    const game = calledGame();
    const options = highlightCallOption(itemOptions(["horn"], 0, false), game, game.defender, ALL_ON);
    const green = options.filter(({ actionColor }) => actionColor === "#00ff00");
    expect(green.map(({ command }) => command)).toEqual([{ type: "tell", call: game.poisonCall }]);
  });

  it("follows a call change for options listed before it", () => {
    const game = calledGame();
    const options = itemOptions(["horn"], 0, false);
    const first = game.poisonCall;
    while (game.poisonCall === first) {
      game.tick();
    }
    const green = highlightCallOption(options, game, game.defender, ALL_ON).filter(
      ({ actionColor }) => actionColor === "#00ff00",
    );
    expect(green.map(({ command }) => command)).toEqual([{ type: "tell", call: game.poisonCall }]);
  });

  it("colors nothing before the first call", () => {
    const { game } = testGame();
    const options = highlightCallOption(itemOptions(["horn"], 0, false), game, game.defender, ALL_ON);
    expect(options.every(({ actionColor }) => actionColor === undefined)).toBe(true);
  });

  it("colors nothing while off", () => {
    const { game } = testGame();
    const off = { ...ALL_ON, highlightCallOption: false };
    const options = highlightCallOption(itemOptions(["horn"], 0, false), game, game.defender, off);
    expect(options.every(({ actionColor }) => actionColor === undefined)).toBe(true);
  });
});
