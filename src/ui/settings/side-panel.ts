import { bindAbout } from "../about/about-dialog";
import { required } from "../dom";
import { bindSideCollapse, type StripActions } from "./side-collapse";
import { bindSideViews } from "./side-views";
import { bindFullScreen } from "./touch-screen";

/** What the side panel's own buttons do. */
interface SidePanelActions extends StripActions {
  readonly pause: () => void;
}

/** Binds the side panel's settings and plugins views, its collapse and full screen buttons, and its About link. */
export function bindSidePanel(side: HTMLElement, storage: Storage | null, actions: SidePanelActions): void {
  bindSideViews(side);
  bindSideCollapse(side, storage, actions);
  bindFullScreen(side);
  bindAbout(side, required(document, "#about"), actions.pause);
}
