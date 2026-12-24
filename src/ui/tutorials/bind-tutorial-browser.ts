import { PRESETS } from "../../strategies/catalog";
import { required } from "../dom";
import { slideFinder, type SimParts } from "./show-in-sim";
import { TutorialBrowser } from "./tutorial-browser";

/** Binds the tutorial browser to its button in the settings. `pause` runs as it opens. */
export function bindTutorialBrowser(settings: HTMLElement, parts: SimParts, pause: () => void): void {
  new TutorialBrowser(required(document, "#tutorials"), required(settings, "[data-tutorials=open]"), {
    presets: PRESETS,
    seat: () => parts.timeline.seat,
    onOpen: pause,
    find: slideFinder(settings, parts),
  });
}
