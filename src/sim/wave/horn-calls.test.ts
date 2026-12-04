import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { heardCall } from "./horn-calls";
import { testGame } from "../test-game";
import { tile } from "../tile";

describe("horn calls", () => {
  const withHealer = () => {
    const { game, input: defenderInput } = testGame({ spawnHealers: false, spawnRunners: false });
    const input = new InputQueue();
    const healer = game.addPlayer(tile(30, 40), "healer", input);
    return { game, defenderInput, input, healer };
  };

  it("tell the partner role on the tick they apply, right or wrong", () => {
    const { game, input, healer } = withHealer();
    const wrong = (["tofu", "crackers", "worms"] as const).find((food) => food !== game.call)!;
    input.push({ type: "tell", call: wrong });
    game.tick();
    expect(game.horns.heardBy("defender")).toBe(wrong);
    expect(game.horns.toldBy(healer)).toBe(wrong);
  });

  it("need the role's own horn, with the call on it", () => {
    const { game, input, healer, defenderInput } = withHealer();
    input.push({ type: "tell", call: "poisoned-meat" });
    game.tick();
    expect(game.horns.heardBy("healer")).toBeNull();
    healer.inventory.remove("healer-horn");
    input.push({ type: "tell", call: "tofu" });
    defenderInput.push({ type: "tell", call: "poisoned-meat" });
    game.tick();
    expect(game.horns.heardBy("defender")).toBeNull();
    expect(game.horns.heardBy("healer")).toBe("poisoned-meat");
  });

  it("blank on a call change", () => {
    const { game, input } = withHealer();
    input.push({ type: "tell", call: game.call });
    game.tick();
    const call = game.call;
    while (game.call === call || game.ticks < 2) {
      game.tick();
    }
    expect(game.horns.heardBy("defender")).toBeNull();
  });

  it("show the partner's call at once with the instant option, from tick 1 of a quick-started wave", () => {
    const { game, healer } = withHealer();
    expect(heardCall(game, game.defender, true)).toBeNull();
    game.tick();
    expect(heardCall(game, game.defender)).toBeNull();
    expect(heardCall(game, game.defender, true)).toBe(game.call);
    expect(heardCall(game, healer, true)).toBe(game.poisonCall);
  });

  it("show the first call on tick 0 without a quick start", () => {
    const { game } = testGame({ quickStart: false });
    expect(heardCall(game, game.defender, true)).toBe(game.call);
  });
});
