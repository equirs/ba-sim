import type { Timeline } from "../../timeline";
import { required } from "../dom";
import type { PresetSelect } from "../setup/preset-select";
import type { SeatSelect } from "../setup/seat-select";
import { showLastSeed } from "../setup/seed-field";
import type { TeamSelect } from "../setup/team-select";
import { writeSetting } from "../setup/wave-conditions";
import type { RestartWave } from "../setup/wave-restart";
import type { FindSlide } from "./slide-search";

export interface SimParts {
  readonly timeline: Timeline;
  readonly presets: PresetSelect;
  readonly seats: SeatSelect;
  readonly team: TeamSelect;
  readonly restart: RestartWave;
}

/**
 * Returns the search for a wave that shows a slide. It picks the slide's preset and seat and fills in the conditions,
 * then plays seeds until the seat's script shows the slide, and moves to the tick it shows on.
 */
export function slideFinder(settings: HTMLElement, { timeline, presets, seats, team, restart }: SimParts): FindSlide {
  return async ({ preset, seat, slide }, conditions, onTry) => {
    presets.pick(preset);
    seats.pick(preset.scrollOrder, seat);
    team.setParams(slide.conditions?.params ?? {});
    Object.entries(conditions).forEach(([setting, value]) => writeSetting(settings, setting, value));
    // blank, so the search starts from a new seed, and so does the next restart
    writeSetting(settings, "seed", "");
    const showsIt = (shown: { readonly slide: { readonly title: string } }) => shown.slide.title === slide.title;
    const found = await restart({
      wanted: (run) => run.tutorials.some((each) => each.seat === seat && each.shown.some(showsIt)),
      onTry,
    });
    if (found) {
      showLastSeed(required(settings, "[data-setting=seed]"), timeline.settings.seed);
      writeSetting(settings, "show-tutorials", true);
      timeline.seek(timeline.tutorials.find(showsIt)!.from);
    }
    return found;
  };
}
