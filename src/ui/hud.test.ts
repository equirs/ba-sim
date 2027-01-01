import { describe, expect, it } from "vitest";
import { InputQueue } from "../sim/controller";
import { testGame } from "../sim/test-game";
import { pushStall } from "../scripting/api/test-stalls";
import { tile } from "../sim/tile";
import type { PidOrder } from "../sim/player/pid";
import { WaveSchedule } from "../sim/wave/schedule";
import {
  eastSideCounts,
  isCheckHeld,
  nextCheckText,
  pidText,
  scrollerSide,
  stallEndText,
  stallText,
  westSideCounts,
} from "./hud";

describe("side panel info", () => {
  it("shows the scroller's stall until it ends", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const input = new InputQueue();
    const main = game.addPlayer(tile(30, 40), "attacker", input, { scroller: true });
    expect(stallText(game)).toBe("–");
    pushStall(input, main, "herblore-cape");
    game.tick();
    const endsOn = game.ticks + 14;
    expect(stallText(game)).toBe(`Herb cape, ends ${(endsOn * 0.6).toFixed(1)}s`);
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
    pushStall(input, main, "nuffs-study");
    game.tick();
    expect(nextCheckText(game)).toBe("7.2s");
    while (game.ticks < 12) {
      game.tick();
    }
    expect(nextCheckText(game)).toBe("13.2s");
  });

  it("marks a spawn check that an interface holds, until the interface closes", () => {
    const { game } = testGame();
    const { schedule } = game;
    const tickTo = (tick: number) => {
      while (game.ticks < tick) {
        game.tick();
      }
    };
    tickTo(8);
    expect(isCheckHeld(game)).toBe(false);
    schedule.clickPrayer(false);
    expect([nextCheckText(game), isCheckHeld(game)]).toEqual(["6.0s", true]);
    tickTo(12);
    expect([nextCheckText(game), isCheckHeld(game)]).toEqual(["6.0s", true]);
    schedule.closeInterface();
    expect([nextCheckText(game), isCheckHeld(game)]).toEqual(["7.8s", false]);
    tickTo(13);
    expect(nextCheckText(game)).toBe("13.8s");
  });

  it("doesn't mark a check that the call change frees in time", () => {
    const schedule = new WaveSchedule();
    for (let tick = 1; tick <= 47; tick++) {
      schedule.advance(tick);
    }
    schedule.readForcingItem("scrawled-note");
    schedule.readForcingItem("stone-tablet");
    expect(schedule.holdsNextCheck(47)).toBe(false);
    expect(schedule.interfaces.open?.item).toBe("stone-tablet");
    expect(schedule.interfaces.entries).toHaveLength(2);
    expect(schedule.advance(48).spawn).toBe(false);
    expect(schedule.advance(49).spawn).toBe(false);
    expect(schedule.advance(50).spawn).toBe(true);
  });

  it("shows the player's place in the turn order", () => {
    const places = (pidOrder: PidOrder) => {
      const { game } = testGame({ pidOrder });
      const player = game.defender;
      const main = game.addPlayer(tile(30, 40), "attacker", new InputQueue(), { scroller: true });
      expect(pidText(game, player)).toBe("–");
      game.tick();
      return [player, main].map((seat) => [pidText(game, seat), scrollerSide(game, seat)]);
    };
    expect(places("scroller-first")).toEqual([
      ["2nd", "after"],
      ["1st", null],
    ]);
    expect(places("scroller-last")).toEqual([
      ["1st", "before"],
      ["2nd", null],
    ]);
  });

  it("counts kills by side, then shows when the last of each kind died", () => {
    const { game } = testGame();
    const { runners, healers } = game;
    const { fighter, ranger } = game.combat;
    [fighter, ranger, runners, healers].forEach((group) => (group.allDeadTick = null));
    [fighter, ranger, runners, healers].forEach((group) => Object.assign(group, { counts: { total: 7, cap: 5 } }));
    expect(westSideCounts(game)).toEqual(["0/7 F", "0/7 R"]);
    expect(eastSideCounts(game)).toEqual(["0/7 R", "0/7 H"]);
    ranger.killed = 2;
    fighter.allDeadTick = 90;
    healers.allDeadTick = 95;
    expect(westSideCounts(game)).toEqual(["54.0 F", "2/7 R"]);
    expect(eastSideCounts(game)).toEqual(["0/7 R", "57.0 H"]);
  });

  it("shows healers as off when they don't spawn", () => {
    const { game } = testGame({ spawnHealers: false });
    expect(eastSideCounts(game)[1]).toBe("off H");
  });
});
