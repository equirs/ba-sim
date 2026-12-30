import type { Seat } from "../../sim/player/scroll-order";
import type { Preset } from "../../scripting/preset";
import { listedTutorials } from "../../scripting/script-info";
import type { TutorialSlide } from "../../ba-sim/core/tutorials";

/** The slides of one seat in a strat. */
export interface StratTutorials {
  readonly preset: Preset;
  readonly slides: readonly TutorialSlide[];
}

/** Returns the seat's tutorials in the presets' order, leaving out strats without any. */
export function tutorialIndex(presets: readonly Preset[], seat: Seat): StratTutorials[] {
  return presets.flatMap((preset) => {
    const script = preset.seats[seat]?.script;
    const slides = script === undefined ? [] : listedTutorials(script);
    return slides.length === 0 ? [] : [{ preset, slides }];
  });
}

/** Returns the seats the presets fill, in the order they first list them. */
export function presetSeats(presets: readonly Preset[]): Seat[] {
  return [...new Set(presets.flatMap(({ seats }) => Object.keys(seats) as Seat[]))];
}
