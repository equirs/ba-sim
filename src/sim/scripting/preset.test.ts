import { describe, expect, it } from "vitest";
import { PRESETS, preset } from "../../strategies/catalog";
import { SEAT_ROLES } from "../scroll-order";
import { presetWave } from "./preset";
import { recordedCommands, recordWave } from "./scripted-game";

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
    const fiftySeven = preset("57s", 6);
    const options = { ...OPTIONS, wave: 6 };
    const perfect = recordWave(options, presetWave(fiftySeven));
    const late = recordWave(options, presetWave(fiftySeven, { params: { defender: { stockClick: 1.8 } } }));
    // the first click other than the horn's call is the stock, whose default 0.6 waits a tick for the call
    const firstClick = (recording: typeof perfect) =>
      Math.min(
        ...[...recordedCommands(recording, "defender")]
          .filter(([, commands]) => commands.some((command) => command.type !== "tell"))
          .map(([tick]) => tick),
      );
    expect(firstClick(perfect)).toBe(3);
    expect(firstClick(late)).toBe(4);
  });
});
