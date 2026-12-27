import { describe, expect, it } from "vitest";
import { PRESETS, preset } from "../strategies/catalog";
import { SEAT_ROLES } from "../sim/player/scroll-order";
import { presetWave } from "./preset";
import { recordedCommands, recordWave } from "./run/scripted-game";

const OPTIONS = { wave: 5, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
const CAPE = preset("Cape");

describe("presets", () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))("fill each seat with a script for its role (%s)", (_, p) => {
    for (const [seat, { script }] of Object.entries(p.seats)) {
      expect(script.role).toBe(SEAT_ROLES[seat as keyof typeof SEAT_ROLES]);
    }
  });

  it("leave out seats the chosen scroll order lacks", () => {
    expect(Object.keys(presetWave(CAPE).scripts)).toEqual([
      "main attacker",
      "2nd attacker",
      "healer",
      "collector",
      "defender",
    ]);
    expect(Object.keys(presetWave(CAPE, { scrollOrder: "AHHCD" }).scripts)).toEqual([
      "main attacker",
      "healer",
      "collector",
      "defender",
    ]);
  });

  it("spawn teammates on their slots, with the first as the scroller", () => {
    const recording = recordWave(OPTIONS, presetWave(CAPE));
    const teammates = recording.seats.filter(({ seat }) => seat !== "defender");
    expect(teammates.map(({ start, scroller }) => [start, scroller])).toEqual([
      [{ x: 31, y: 18 }, true],
      [{ x: 30, y: 17 }, false],
      [{ x: 32, y: 17 }, false],
      [{ x: 29, y: 16 }, false],
    ]);
  });

  it("play chosen parameters over the defaults", () => {
    const standard = preset("Standard", 1);
    const options = { ...OPTIONS, wave: 1 };
    // an idle collector only calls with the horn
    const clicks = (recording: ReturnType<typeof recordWave>) =>
      [...recordedCommands(recording, "collector")].some(([, commands]) =>
        commands.some((command) => command.type !== "tell"),
      );
    expect(clicks(recordWave(options, presetWave(standard)))).toBe(true);
    expect(clicks(recordWave(options, presetWave(standard, { params: { collector: { idle: true } } })))).toBe(false);
  });
});
