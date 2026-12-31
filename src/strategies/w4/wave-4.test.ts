import { describe, expect, it } from "vitest";
import { waveSeconds, waveTick } from "../../sim/wave/schedule";
import type { DefenderScript } from "../../scripting/script";
import { play } from "../../scripting/run/sweep";
import { tile } from "../../sim/tile";
import { presetWave } from "../../scripting/preset";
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

describe("standard wave 4", () => {
  const options = { ...presetWave(preset("Standard", 4)), depth: 1, attackersPotted: true };

  it("calls sh once the first three healers have all their first call foods", () => {
    let calledOn: number | null = null;
    play({ ...options, seed: 23 }, [], (game) => {
      const sh = game.messages.find(({ channel, text }) => channel === "friends" && text.toLowerCase() === "sh");
      calledOn ??= sh?.tick ?? null;
    });
    expect(calledOn).toBe(waveTick(22.8));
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
