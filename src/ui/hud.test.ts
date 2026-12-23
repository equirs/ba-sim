import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { pushStall } from "../sim/test-stalls";
import { tile } from "../sim/tile";
import { ScrollerInterfaces } from "../sim/wave/scroller-interfaces";
import { eastSideCounts, interfaceDots, nextCheckText, stallEndText, stallText, westSideCounts } from "./hud";

describe("side panel info", () => {
  it("shows the scroller's stall until it ends", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const input = new InputQueue();
    const main = game.addPlayer(tile(30, 40), "attacker", input, { scroller: true });
    expect(stallText(game)).toBe("–");
    pushStall(input, main, "herblore-cape");
    game.tick();
    const endsOn = game.ticks + 14;
    expect(stallText(game)).toBe(`Herblore cape, ends ${(endsOn * 0.6).toFixed(1)}s`);
    expect(stallEndText(game)).toBe(`${(endsOn * 0.6).toFixed(1)}s`);
    while (game.ticks < endsOn) {
      game.tick();
    }
    expect(stallText(game)).toBe("–");
    expect(stallEndText(game)).toBeNull();
  });

  it("shows the next spawn check, pushed back by the scroller's stall", () => {
    const { game } = testGame({ spawnHealers: false });
    const input = new InputQueue();
    const main = game.addPlayer(tile(30, 40), "attacker", input, { scroller: true });
    expect(nextCheckText(game)).toBe("6.0s");
    while (game.ticks < 9) {
      game.tick();
    }
    pushStall(input, main, "shrink");
    game.tick();
    expect(nextCheckText(game)).toBe("7.8s");
    while (game.ticks < 13) {
      game.tick();
    }
    expect(nextCheckText(game)).toBe("13.8s");
  });

  it("shows a dot for each interface, and at least two", () => {
    const interfaces = new ScrollerInterfaces();
    expect(interfaceDots(interfaces)).toEqual(["empty", "empty"]);
    interfaces.read("scrawled-note");
    interfaces.close();
    [1, 2, 3].forEach((clickedOn) => interfaces.clickPrayer(true, clickedOn));
    expect(interfaceDots(interfaces)).toEqual(["guaranteed", "queued", "queued", "queued"]);
    interfaces.process();
    expect(interfaceDots(interfaces)).toEqual(["open", "empty"]);
  });

  it("counts kills by side, then shows when the last of each kind died", () => {
    const { game } = testGame();
    const { runners, healers } = game;
    const { fighter, ranger } = game.combat;
    [fighter, ranger, runners, healers].forEach((group) => (group.allDeadTick = null));
    [fighter, ranger, runners, healers].forEach((group) => Object.assign(group, { counts: { total: 7, cap: 5 } }));
    expect(westSideCounts(game)).toEqual(["0 / 7 F", "0 / 7 R"]);
    expect(eastSideCounts(game)).toEqual(["0 / 7 R", "0 / 7 H"]);
    ranger.killed = 2;
    fighter.allDeadTick = 90;
    healers.allDeadTick = 95;
    expect(westSideCounts(game)).toEqual(["54.0 F", "2 / 7 R"]);
    expect(eastSideCounts(game)).toEqual(["0 / 7 R", "57.0 H"]);
  });

  it("shows healers as off when they don't spawn", () => {
    const { game } = testGame({ spawnHealers: false });
    expect(eastSideCounts(game)[1]).toBe("off H");
  });
});
