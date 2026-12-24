import type { Seat } from "../../sim/player/scroll-order";
import type { Preset } from "../../sim/scripting/preset";
import type { TutorialSlide } from "../../sim/scripting/module/core/tutorials";

/** The slides of one seat in a strat. */
export interface StratTutorials {
  readonly preset: Preset;
  readonly slides: readonly TutorialSlide[];
}

/** Returns the seat's tutorials in the presets' order, leaving out strats without any. */
export function tutorialIndex(presets: readonly Preset[], seat: Seat): StratTutorials[] {
  return presets.flatMap((preset) => {
    const slides = preset.seats[seat]?.script.tutorials ?? [];
    return slides.length === 0 ? [] : [{ preset, slides }];
  });
}

/** Returns the seats the presets fill, in the order they first list them. */
export function presetSeats(presets: readonly Preset[]): Seat[] {
  return [...new Set(presets.flatMap(({ seats }) => Object.keys(seats) as Seat[]))];
}
