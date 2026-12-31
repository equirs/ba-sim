import { describe, expect, it } from "vitest";
import { NORTH_OF_TRAP } from "../../ba-sim/tiles";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { SweepResult } from "../../scripting/run/sweep";
import { npcCanSee } from "../../sim/map/line-of-sight";
import { sameTile, tile, type Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const ONE_X = presetWave(preset("60s"));
const TWO_X = presetWave(preset("60s"), { params: { healer: { twoX: true } } });
const labels = (result: SweepResult) => result.notes.map((note) => note.label);

describe("60s wave 6 defender", () => {
  // the last runner dies at 77.4 without the food
  it("recovers a first runner that goes west twice with food west of the hammer", () => {
    expect(playFixed(TWO_X, { runners: "ww s w s s e" }).allDeadTick).toBe(waveTick(57.0));
  });

  it.each(["s", "e", "w"])("stays out of sight of the healers spawning at 12.0 and 24.0 on %s", (runners) => {
    const seen: number[] = [];
    playFixed(TWO_X, { runners, until: 27.0 }, (game) => {
      const spawning = [12.0, 24.0].map(waveTick).includes(game.ticks);
      if (spawning && npcCanSee(game.map, game.layout.healerSpawn, game.defender.position)) {
        seen.push(game.ticks);
      }
    });
    expect(seen).toEqual([]);
  });

  it("repairs on the north food when the dying runner despawns as they step onto it", () => {
    const fixed = { runners: "w e", healers: { 2: "h (72,68)", 3: "h" }, until: 48.0 };
    const repair = playFixed(ONE_X, fixed).notes.find((note) => note.label === "repaired on the north food");
    expect(repair?.tick).toBe(waveTick(34.8));
  });

  it("stays on the north food until the 37.8 click, even when the repair ends early", () => {
    let on: Tile | undefined;
    playFixed(TWO_X, { runners: "s e e", until: 42.0 }, (game) => {
      on = game.ticks === waveTick(37.8) ? game.defender.position : on;
    });
    expect(on).toEqual(NORTH_OF_TRAP);
  });

  // a tick earlier hard crashes them, and the last dies at 61.8
  it("steps off the north food so the runners held off it soft crash", () => {
    expect(playFixed(TWO_X).allDeadTick).toBe(waveTick(57.0));
  });

  it("brings the 42s onto the block spot before stepping out", () => {
    let fortyTwo: Tile | undefined;
    playFixed(TWO_X, { until: 48.0 }, (game) => {
      fortyTwo = game.healers.list.find(({ id }) => id === 5)?.position;
    });
    expect(fortyTwo).toEqual({ x: 47, y: 39 });
  });

  // the 24s roams off, which makes the healer player late to the block
  it("steps out to repair only with the healer player on the block", () => {
    let healerAt: Tile | undefined;
    playFixed(TWO_X, { healers: { 4: "h (93,84)" }, until: 60.0 }, (game, scripted) => {
      if (game.ticks >= waveTick(45.0) && sameTile(game.defender.position, tile(46, 34))) {
        healerAt ??= scripted.playerOf("healer")!.position;
      }
    });
    expect(healerAt).toEqual({ x: 46, y: 39 });
  });

  // 61.8 with the usual relure
  it("lures the 42s from next to the trap when the north repair ends too late for the relure", () => {
    let chargesAtMulti: number | undefined;
    const result = playFixed(TWO_X, { runners: "ew w s s s e" }, (game) => {
      chargesAtMulti = game.ticks === waveTick(54.0) ? game.traps.east.charges : chargesAtMulti;
    });
    expect(labels(result)).toContain("late relure from next to the trap");
    expect(chargesAtMulti).toBe(2);
    expect(result.waveEndTick).toBe(waveTick(60.0));
  });
});

describe("60s wave 6 multikill", () => {
  const wave = (fixed: FixedWave) => playFixed(TWO_X, fixed);

  // 67.2 without the hold
  it("waits for an earlier runner that's late to the stack, and ends the wave at 61.8", () => {
    const result = wave({ runners: "s e e s s s" });
    expect(labels(result)).toContain("held the multikill until 55.8");
    expect(result.waveEndTick).toBe(waveTick(61.8));
  });

  // 66.6 without the hold
  it("waits until 60.0 for a last runner spawned at 42.0 that goes west, and ends the wave at 63.0", () => {
    const result = wave({ runners: "w w e s s w" });
    expect(labels(result)).toContain("held the multikill until 60.0");
    expect(result.waveEndTick).toBe(waveTick(63.0));
  });

  it("doesn't wait for a last runner that spawned earlier and goes west", () => {
    expect(wave({ runners: "s s s s s w" }).waveEndTick).toBe(waveTick(60.0));
  });

  // 76.2 without the call
  it("has the collector shoot a runner the empty trap left alive", () => {
    const result = wave({ runners: "s e w ssw s s" });
    expect(labels(result)).toContain("called shoot runner for the empty trap");
    expect(result.waveEndTick).toBe(waveTick(66.6));
  });

  it("steps south, which leaves a last east runner's way to the stack clear", () => {
    expect(wave({ runners: "w w s s s e" }).waveEndTick).toBe(waveTick(60.0));
  });

  it("is followed by food for the runners that outlive it", () => {
    const fixed = { runners: "wwswew we s w s e", healers: { 2: "h 15.0(-17,61)" }, until: 150.0 };
    expect(playFixed(ONE_X, fixed).waveEndTick).not.toBeNull();
  });
});
