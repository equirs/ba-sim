import { describe, expect, it } from "vitest";
import { startRepair, stock } from "./items/defender-actions";
import { InputQueue } from "./controller";
import { examineText } from "./commands/examines";
import { testGame } from "./test-game";
import { tile } from "./tile";

describe("game messages", () => {
  it("opens each wave with its header for everyone", () => {
    const { game } = testGame({ wave: 7 });
    expect(game.messages).toEqual([{ tick: 0, text: "---- Wave: 7 ----", to: null }]);
  });

  it("keeps a player's action messages from their teammates", () => {
    const { game } = testGame();
    const healer = game.addPlayer(tile(30, 40), "healer", new InputQueue());
    stock(game, game.defender);
    startRepair(game, healer, game.traps.east);
    const seenBy = (player: typeof healer) =>
      game.messages.filter(({ to }) => to === null || to === player).map(({ text }) => text);
    expect(seenBy(game.defender)).toEqual([
      "---- Wave: 1 ----",
      "You fill up your inventory with food from the dispenser.",
    ]);
    expect(seenBy(healer)).toEqual(["---- Wave: 1 ----", "You must be the defender to use the trap."]);
  });

  it("sends the examined thing's text to the player, even while they stall", () => {
    const { game, input } = testGame();
    game.defender.activity = { kind: "stall", stall: "book-of-egg", startedOn: game.ticks, finishesOn: game.ticks + 5 };
    input.push({ type: "examine", kind: "npc", name: "Penance Runner" });
    game.tick();
    expect(game.messages.at(-1)).toMatchObject({ text: examineText("npc", "Penance Runner"), to: game.defender });
  });
});
