import type { Point } from "../render/camera";
import type { ClientLayout } from "../render/view";
import type { Size } from "./gui-canvas";

// the viewport container is the canvas less these sizes (161.7 classic, 164.7 modern)
const CONTAINER_MARGIN: Readonly<Record<ClientLayout, Size>> = {
  classic: { width: 250, height: 165 },
  modern: { width: 215, height: 165 },
};

/** The main modal slot (e.g. 164.16), which the viewport container centers. */
export const MAIN_MODAL_SIZE: Size = { width: 512, height: 334 };

/** Returns the size of the viewport container, which interfaces over the game view mount in. */
export function viewportSize(view: Size, layout: ClientLayout): Size {
  const margin = CONTAINER_MARGIN[layout];
  return { width: view.width - margin.width, height: view.height - margin.height };
}

/** Returns the top-left of the main modal slot, where interfaces like the scrawled note open. */
export function mainModalOrigin(view: Size, layout: ClientLayout): Point {
  const viewport = viewportSize(view, layout);
  return {
    x: (viewport.width - MAIN_MODAL_SIZE.width) >> 1,
    y: (viewport.height - MAIN_MODAL_SIZE.height) >> 1,
  };
}
