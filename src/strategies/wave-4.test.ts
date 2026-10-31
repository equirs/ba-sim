import { describe, expect, it } from "vitest";
import { waveSeconds } from "../sim/schedule";
import type { DefenderScript } from "../sim/scripting/script";
import { scriptOf } from "../sim/scripting/script-info";
import { play, sweep, type SweepResult } from "../sim/scripting/sweep";
import { tile } from "../sim/tile";
import { henkeSetUp, RECOVERY_FOOD, recoverWestRunner } from "./henke";
import { soloWaveFour } from "./wave-4";

function seconds(tick: number | null | undefined): number {
  return tick === null || tick === undefined ? Infinity : waveSeconds(tick);
}

function slowest(results: SweepResult[]): number {
  return Math.max(...results.map((result) => seconds(result.allDeadTick)));
}

describe("west runner recovery with a Henke mainstack", () => {
  const recovery: DefenderScript = function* (d) {
    yield* henkeSetUp(d, () => RECOVERY_FOOD);
    yield* recoverWestRunner(d);
  };
  // the same food, waiting north-east of it so the runner passes unbumped
  const noBump: DefenderScript = function* (d) {
    yield* henkeSetUp(d, () => RECOVERY_FOOD);
    yield* d.startWalking(RECOVERY_FOOD);
    yield* d.dropCallOnArrival(1);
    yield* d.walkTo(tile(RECOVERY_FOOD.x + 1, RECOVERY_FOOD.y + 1));
  };
  const firstDeath = (script: DefenderScript) =>
    seconds(play({ wave: 4, script, depth: 1, maxTicks: 80 }, ["w"]).deathTicks[0]);

  it("lands the recovery food at 12.0, dropped on arriving at 11.4, the earliest possible", () => {
    const { notes } = play({ wave: 4, script: recovery, depth: 1, maxTicks: 30 }, ["w"]);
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
    expect(slowest(sweep({ wave: 4, script: scriptOf(soloWaveFour), depth: 2 }))).toBeLessThanOrEqual(42);
  });

  it("lets a second east runner eat the trap food first when clicking onto it at 32.4", () => {
    expect(
      seconds(
        play({ wave: 4, script: scriptOf(soloWaveFour, { trapFoodClick: 32.4 }), depth: 1 }, ["e", "e", "s", "s"])
          .allDeadTick,
      ),
    ).toBeGreaterThan(42);
  });
});
