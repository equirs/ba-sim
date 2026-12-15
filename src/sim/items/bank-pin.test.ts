import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Command } from "../commands/commands";
import type { GameOptions } from "../game-options";
import { testGame } from "../test-game";
import { tile } from "../tile";

function scroller(options: Partial<GameOptions> = { pretypedWrongPins: 0 }) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false, ...options });
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 46), "attacker", input, { scroller: true });
  const click = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
  };
  // opens the pad and enters a PIN a tick later, returning the stall it starts
  const wrongPin = () => {
    click({ type: "bond-pouch" });
    click({ type: "enter-pin", pin: "1234" });
    return game.schedule.isStalled(game.ticks) ? game.schedule.stallEndsOn - game.ticks : 0;
  };
  return { game, player, click, wrongPin };
}

describe("bank PIN", () => {
  it("stalls for 20 ticks on the 2nd wrong PIN in a row and 30 on the 3rd, as the pad closes", () => {
    const { game, player, wrongPin } = scroller();
    expect(wrongPin()).toBe(0);
    expect(player.pinPadOpenedOn).toBeNull();
    expect(wrongPin()).toBe(20);
    while (game.schedule.isStalled(game.ticks) || player.activity !== null) {
      game.tick();
    }
    expect(wrongPin()).toBe(30);
  });

  it("counts 2 wrong PINs typed before the wave unless set, so the first in it stalls for 30 ticks", () => {
    const { game, wrongPin } = scroller({});
    expect(game.options.pretypedWrongPins).toBeUndefined();
    expect(wrongPin()).toBe(30);
  });

  it("keeps the pad open without holding the wave's checks", () => {
    const { game, player, click } = scroller();
    click({ type: "bond-pouch" });
    expect(player.pinPadOpenedOn).toBe(game.ticks);
    expect(game.schedule.interfaces.holding).toBe(false);
  });

  it("takes a PIN only from the tick after the pad opens, and closes on other clicks", () => {
    const { player, click } = scroller();
    click({ type: "bond-pouch" }, { type: "enter-pin", pin: "1234" });
    expect(player.wrongPins).toBe(0);
    click({ type: "close-interface" });
    expect(player.pinPadOpenedOn).toBeNull();
    click({ type: "enter-pin", pin: "1234" });
    expect(player.wrongPins).toBe(0);
  });
});
