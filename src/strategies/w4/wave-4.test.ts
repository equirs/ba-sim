import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import type { DefenderScript } from "../../scripting/script";
import { play } from "../../scripting/run/sweep";
import { tile } from "../../sim/tile";
import { playFixed } from "../../scripting/run/play-fixed";
import { preset } from "../catalog";
import { RECOVERY_FOOD, recoverWestRunner } from "../../ba-sim/utils/defender/west-runners";
import { HENKE_MAINSTACK, HENKE_TRAIL, NORTH_WEST_OF_TRAP } from "../../ba-sim/tiles";

function seconds(tick: number | null | undefined): number {
  return tick === null || tick === undefined ? Infinity : waveSeconds(tick);
}

describe("west runner recovery with a Henke mainstack", () => {
  const setUp: DefenderScript = function* (d) {
    yield* d.stock();
    yield* d.startWalking(NORTH_WEST_OF_TRAP);
    yield* d.dropOnArrival(4, HENKE_MAINSTACK);
    yield* d.waitUntilOn(HENKE_TRAIL);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(3, RECOVERY_FOOD);
  };
  const recovery: DefenderScript = function* (d) {
    yield* setUp(d);
    yield* recoverWestRunner(d);
  };
  // the same food, waiting north-east of it so the runner passes unbumped
  const noBump: DefenderScript = function* (d) {
    yield* setUp(d);
    yield* d.startWalking(RECOVERY_FOOD);
    yield* d.dropOnArrival(1);
    yield* d.walkTo(tile(RECOVERY_FOOD.x + 1, RECOVERY_FOOD.y + 1));
  };
  const firstDeath = (script: DefenderScript) =>
    seconds(play({ wave: 4, scripts: { defender: script }, depth: 1, maxTicks: 80 }, ["w"]).deathTicks[0]);

  it("lands the recovery food at 12.0, dropped on arriving at 11.4, the earliest possible", () => {
    const { notes } = play({ wave: 4, scripts: { defender: recovery }, depth: 1, maxTicks: 30 }, ["w"]);
    expect(seconds(notes.find((note) => note.label === "recovery food landed")?.tick)).toBeCloseTo(12.0);
  });

  it("kills a bumped first west runner at 24.0", () => {
    expect(firstDeath(recovery)).toBeCloseTo(24.0);
  });

  it("makes an unbumped first west runner crash", () => {
    expect(firstDeath(noBump)).toBeGreaterThan(36);
  });
});

describe("W4 Standard", () => {
  it("has the healer call sh once the first three healers have all their first call foods", () => {
    let calledOn: number | null = null;
    let foods: number[] = [];
    playFixed(preset("Standard", 4), { until: 30.0 }, (game) => {
      const sh = game.messages.find(({ channel, text }) => channel === "friends" && text.toLowerCase() === "sh");
      if (calledOn === null && sh !== undefined) {
        calledOn = sh.tick;
        foods = game.healers.list.map(({ foodsEaten }) => foodsEaten);
      }
    });
    expect(calledOn).toBe(waveTick(21.6));
    expect(foods).toEqual([2, 5, 4]);
  });

  it("has the 2a swing the claws only for specs, even after holding one over the call change", () => {
    const swings: { on: number; spec: boolean }[] = [];
    let readyBefore = 0;
    playFixed(preset("Standard", 4), {}, (game, scripted) => {
      const { attackReadyOn, equipment, appearance } = scripted.playerOf("2nd attacker")!;
      if (attackReadyOn !== readyBefore && equipment.weapon === "dragon-claws") {
        swings.push({ on: game.ticks, spec: appearance.animation?.kind === "spec" });
      }
      readyBefore = attackReadyOn;
    });
    // without the hold, the first goes out on 30.6
    expect(swings).toEqual([
      { on: waveTick(32.4), spec: true },
      { on: waveTick(36.6), spec: true },
    ]);
  });
});
