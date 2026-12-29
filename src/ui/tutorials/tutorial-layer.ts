import type { ClientGui } from "../../gui/client-gui";
import type { LosMarker, SightLines } from "../../markers/los-marker";
import type { DisplayOptions } from "../../render/view";
import type { ViewSwitch } from "../../render/view-switch";
import type { Timeline } from "../../timeline";
import type { SeatTutorials } from "./seat-tutorials";
import { TutorialOverlay } from "./tutorial-overlay";

// the same for every player, so a tutorial's text can name it
const LOS_COLOR = "#ff0000";

/** The parts of the page that tutorials show over or read. */
export interface TutorialParts {
  readonly tutorials: SeatTutorials;
  readonly timeline: Timeline;
  readonly views: ViewSwitch;
  readonly gui: ClientGui;
  readonly los: LosMarker;
  readonly display: DisplayOptions;
}

/** The shown tutorial's drawing, called each frame. */
export interface TutorialLayer {
  /** Returns the sight lines of the tutorial's tile, else of the marked one if it shows. */
  sightLines(): SightLines | null;
  update(progress: number): void;
}

/** Draws the shown tick's tutorial over the view. */
export function tutorialLayer(area: HTMLElement, parts: TutorialParts): TutorialLayer {
  const { tutorials, timeline, views, gui, los, display } = parts;
  const overlay = new TutorialOverlay(area);
  return {
    sightLines: () => {
      const { map, region } = timeline.game;
      const tile = tutorials.shown?.los ?? null;
      if (tile !== null) {
        return { ...los.sightLinesFrom(map, tile), color: LOS_COLOR };
      }
      return display.showMarkedLos ? los.sightLines(map, region) : null;
    },
    update: (progress) =>
      overlay.update(tutorials.shown, {
        view: views.active,
        frame: { game: timeline.game, player: timeline.player, progress },
        gui: gui.loadoutView(),
        slots: timeline.shownInventory,
        minimap: gui.minimap,
        range: display,
      }),
  };
}
