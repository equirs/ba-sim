import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { chatModalOrigin } from "../chat/chatbox";
import { launcherOptions } from "./egg-launcher-interface";

const VIEW = { width: 1040, height: 750 };
const ORIGIN = chatModalOrigin(VIEW);
const at = (x: number, y: number) => ({ x: ORIGIN.x + x, y: ORIGIN.y + y });

describe("egg launcher menu", () => {
  it("sits centered over the chat, in the chatbox's interface slot", () => {
    expect(ORIGIN).toEqual({ x: 20, y: VIEW.height - 165 + 23 });
  });

  it("fires the egg whose name is under the pointer at the column's penance", () => {
    const { game } = testGame({ wave: 6 });
    game.cannon.load("red", 1);
    expect(launcherOptions(game, game.defender, VIEW, at(40, 45))).toEqual([
      {
        action: "Explosive egg",
        target: { name: "-> Healer", kind: "item", color: "#ffffff" },
        command: { type: "fire", egg: "red", at: "healer" },
      },
    ]);
    expect(launcherOptions(game, game.defender, VIEW, at(330, 15))[0]).toMatchObject({
      action: "Poison egg",
      command: { type: "fire", egg: "green", at: "ranger" },
    });
  });

  it("fires stun eggs", () => {
    const { game } = testGame({ wave: 6 });
    game.cannon.load("blue", 1);
    expect(launcherOptions(game, game.defender, VIEW, at(140, 75))).toMatchObject([
      { action: "Stun egg", command: { type: "fire", egg: "blue", at: "runner" } },
    ]);
  });

  it("only offers its close button while the hopper is empty", () => {
    const { game } = testGame({ wave: 6 });
    expect(launcherOptions(game, game.defender, VIEW, at(40, 45))).toEqual([]);
    expect(launcherOptions(game, game.defender, VIEW, at(460, 10))).toEqual([
      { action: "Close", target: null, command: { type: "close-launcher" } },
    ]);
  });

  it("shows the queen's column in every wave", () => {
    const { game } = testGame({ wave: 6 });
    game.cannon.load("red", 1);
    expect(launcherOptions(game, game.defender, VIEW, at(420, 80))).toMatchObject([
      { action: "Omega egg", command: null },
    ]);
  });
});
