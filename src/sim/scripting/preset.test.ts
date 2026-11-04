import { describe, expect, it } from "vitest";
import { PRESETS, preset } from "../../strategies/catalog";
import { SEAT_ROLES } from "../scroll-order";
import { presetWave } from "./preset";
import { recordWave } from "./scripted-game";

const OPTIONS = { wave: 5, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };
const CAPE = preset("Cape 45s");

describe("presets", () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))("fill each seat with a script for its role (%s)", (_, p) => {
    expect(p.defender.script.role).toBe("defender");
    for (const [seat, { script }] of Object.entries(p.teammates ?? {})) {
      expect(script.role).toBe(SEAT_ROLES[seat as keyof typeof SEAT_ROLES]);
    }
  });

  it("leave out teammates whose seat the chosen scroll order lacks", () => {
    expect(presetWave(CAPE).teammates.map(({ seat }) => seat)).toEqual(["main attacker", "2nd attacker", "collector"]);
    expect(presetWave(CAPE, { scrollOrder: "AHHCD" }).teammates.map(({ seat }) => seat)).toEqual([
      "main attacker",
      "collector",
    ]);
  });

  it("spawn teammates on their slots, with the first as the scroller", () => {
    const recording = recordWave(OPTIONS, presetWave(CAPE));
    expect(recording.teammates.map(({ start, scroller }) => [start, scroller])).toEqual([
      [{ x: 31, y: 18 }, true],
      [{ x: 30, y: 17 }, false],
      [{ x: 32, y: 17 }, false],
      [{ x: 29, y: 16 }, false],
    ]);
  });

  it("play chosen parameters over the defaults", () => {
    const perfect = recordWave(OPTIONS, presetWave(CAPE));
    const late = recordWave(OPTIONS, presetWave(CAPE, { params: { defender: { stockClick: 1.2 } } }));
    expect(Math.min(...perfect.defender.keys())).toBe(2);
    expect(Math.min(...late.defender.keys())).toBe(3);
  });
});
