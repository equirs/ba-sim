import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import type { DefenderScript } from "../../sim/scripting/script";
import { scriptOf } from "../../sim/scripting/script-info";
import { play, sweep, type SweepResult } from "../../sim/scripting/sweep";
import { tile } from "../../sim/tile";
import { presetWave } from "../../sim/scripting/preset";
import { preset } from "../catalog";
import { RECOVERY_FOOD, recoverWestRunner } from "../../sim/scripting/module/utils/defender/west-runners";
import { HENKE_MAINSTACK, HENKE_TRAIL, NORTH_WEST_OF_TRAP } from "../../sim/scripting/module/tiles";
import soloWaveFour from "./w4-standard-def";

function seconds(tick: number | null | undefined): number {
  return tick === null || tick === undefined ? Infinity : waveSeconds(tick);
}

function slowest(results: SweepResult[]): number {
  return Math.max(...results.map((result) => seconds(result.allDeadTick)));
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

describe("solo wave 4", () => {
  it("kills every two-movement permutation by 42.0", () => {
    expect(slowest(sweep({ wave: 4, scripts: { defender: scriptOf(soloWaveFour) }, depth: 2 }))).toBeLessThanOrEqual(
      42,
    );
  });
});

describe("standard wave 4", () => {
  const options = { ...presetWave(preset("Standard", 4)), depth: 1, attackersPotted: true };

  it.each([1, 2])(
    "ends at 42.0 for every first movement on seed %i",
    (seed) => {
      for (const result of sweep({ ...options, seed })) {
        expect(result.failures).toEqual([]);
        expect(result.waveEndTick).toBe(waveTick(42.0));
      }
      // sweeps take a few seconds, more under a full run's load
    },
    30_000,
  );

  it("calls sh once the first three healers have all their first call foods", () => {
    let calledOn: number | null = null;
    play({ ...options, seed: 1 }, [], (game) => {
      const sh = game.messages.find(({ channel, text }) => channel === "friends" && text.toLowerCase() === "sh");
      calledOn ??= sh?.tick ?? null;
    });
    expect(calledOn).toBe(waveTick(22.8));
  });

  // a bumped east first runner delays the last spawn past the 36.0 multikill, so the defender holds the trap food
  it("ends at 48.0 on seed 104 with the last runner late", () => {
    const result = play({ ...options, seed: 104 }, []);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(48.0));
  });

  // the permless solo strat with an idle collector
  it("ends at 42.0 on s s s w with an idle collector and the solo permless toggle", () => {
    const params = { collector: { idle: true }, defender: { soloPermless: true } };
    const solo = { ...presetWave(preset("Standard", 4), { params }), depth: 1, attackersPotted: true };
    const result = play({ ...solo, seed: 1797020829904 }, ["s", "s", "s", "w"]);
    expect(result.failures).toEqual([]);
    expect(result.waveEndTick).toBe(waveTick(42.0));
  });
});

describe("W4 Standard 2a", () => {
  it("swings the claws only for specs, lighting the bar again after holding over the call change", () => {
    const swings: { weapon: string | null; spec: boolean }[] = [];
    let readyBefore = 0;
    play({ ...presetWave(preset("Standard", 4)), seed: 1, depth: 1, maxTicks: 120 }, [], (game) => {
      const { player } = game.participants.find(({ seat }) => seat === "2nd attacker")!;
      if (player.attackReadyOn !== readyBefore) {
        readyBefore = player.attackReadyOn;
        swings.push({ weapon: player.equipment.weapon, spec: player.appearance.animation?.kind === "spec" });
      }
    });
    const claws = swings.filter(({ weapon }) => weapon === "dragon-claws");
    expect(claws.length).toBeGreaterThan(0);
    expect(claws.every(({ spec }) => spec)).toBe(true);
  });
});
