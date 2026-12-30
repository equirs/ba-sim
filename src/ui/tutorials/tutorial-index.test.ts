import { describe, expect, it } from "vitest";
import { PRESETS } from "../../strategies/catalog";
import { presetWave } from "../../scripting/preset";
import { listedTutorials } from "../../scripting/script-info";
import { playOut } from "../../scripting/run/wave-run";
import type { GameOptions } from "../../sim/game-options";
import type { HealerRoam } from "../../sim/penance/healers/healer-control";
import type { TutorialSlide } from "../../ba-sim/core/tutorials";
import { parseHealerLures } from "../plugins/healer-lures";
import { parseMovements } from "../settings/settings-panel";
import { forcedCalls } from "../setup/forced-calls";
import { conditionFields } from "./slide-search";
import w1StandardDef from "../../strategies/w1/w1-standard-def";
import { presetSeats, tutorialIndex } from "./tutorial-index";

const LISTED = presetSeats(PRESETS).flatMap((seat) =>
  tutorialIndex(PRESETS, seat).flatMap(({ preset, slides }) => slides.map((slide) => ({ preset, seat, slide }))),
);

function options(wave: number, seed: number): GameOptions {
  return { wave, seed, hammerEquipped: true, defenderLevel: 5, runnerMovements: [], spawnCombatNpcs: true };
}

describe("tutorialIndex", () => {
  it("lists a seat's slides by strat in the presets' order", () => {
    const [first] = tutorialIndex(PRESETS, "defender");
    expect(first).toMatchObject({ preset: { wave: 1, name: "Standard" } });
    expect(first!.slides[0]).toBe(listedTutorials(w1StandardDef)[0]);
    expect(presetSeats(PRESETS)).toContain("2nd attacker");
  });

  // a slide a script shows without listing it would be missing from the browser
  it("lists every slide the presets' scripts show, except sim only ones", () => {
    for (const preset of PRESETS.filter((each) => Object.values(each.seats).some(({ script }) => script.tutorials))) {
      for (const seed of [1, 2, 3, 4]) {
        for (const { seat, shown } of playOut(options(preset.wave, seed), presetWave(preset)).tutorials) {
          const listed = listedTutorials(preset.seats[seat]!.script).map(({ title }) => title);
          const slides = shown.filter(({ slide }) => !slide.simOnly);
          slides.forEach(({ slide }) => expect(listed).toContain(slide.title));
        }
      }
    }
  });

  // Show in sim looks for the slide the same way, in more seeds
  it.each(LISTED)("finds a wave that shows $slide.title in $preset.wave $preset.name", ({ preset, seat, slide }) => {
    const team = presetWave(preset, { params: slide.conditions?.params ?? {} });
    const shows = (seed: number) =>
      playOut({ ...options(preset.wave, seed), ...conditionOptions(slide) }, team).tutorials.some(
        (each) => each.seat === seat && each.shown.some((shown) => shown.slide.title === slide.title),
      );
    expect(Array.from({ length: 30 }, (_, i) => i + 1).some(shows)).toBe(true);
  });
});

function conditionOptions(slide: TutorialSlide): Partial<GameOptions> {
  const fields = conditionFields(slide);
  const roam = fields["healer-roam"] as HealerRoam;
  return {
    runnerMovements: parseMovements(fields.movements!),
    healerControl: { ...parseHealerLures(fields["healer-lures"]!), all: { roam } },
    forcedCalls: forcedCalls((role) => fields[`calls-${role}`]!),
  };
}
