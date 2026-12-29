import { describe, expect, it } from "vitest";
import { presetWave } from "./scripting/preset";
import { playOut } from "./scripting/run/wave-run";
import { tile } from "./sim/tile";
import { preset } from "./strategies/catalog";
import { Timeline } from "./timeline";

describe("Timeline tutorials", () => {
  it("shows your seat's tutorials from an adopted run, and keeps those shown before you take over", () => {
    const options = {
      wave: 1,
      seed: 4,
      hammerEquipped: true,
      defenderLevel: 5,
      runnerMovements: [],
      spawnCombatNpcs: true,
    } as const;
    const team = presetWave(preset("Standard", 1));
    const timeline = new Timeline(options);
    const run = playOut(options, team);
    const shown = run.tutorials.find(({ seat }) => seat === "defender")!.shown;
    timeline.adopt(options, team, "defender", structuredClone(run));
    expect(timeline.tutorials).toEqual(shown);
    const { from } = shown[0]!;
    timeline.seek(from + 1);
    timeline.push({ type: "walk", target: tile(36, 40) });
    timeline.step();
    expect(timeline.tutorials).toMatchObject([{ from, to: from + 1 }]);
    timeline.play("healer");
    expect(timeline.tutorials).not.toEqual([]);
    const defenders = shown.map(({ slide }) => slide.title);
    expect(timeline.tutorials.filter(({ slide }) => defenders.includes(slide.title))).toEqual([]);
  });
});
