import type { TileMarkers } from "../markers/tile-markers";
import type { ViewSwitch } from "../render/view-switch";
import type { Timeline } from "../timeline";
import type { Tile } from "../sim/tile";
import { ContextMenu, type MenuEntry } from "./context-menu";
import { menuOptions } from "./menu-options";

const ZOOM_STEP = 1.1;

/**
 * Turns clicks on the views' canvases into queued commands, with OSRS left-click and right-click menu behavior. Shift
 * makes a left-click walk, and adds RuneLite's "Mark tile" option to the right-click menu.
 */
export function bindViewInput(area: HTMLElement, views: ViewSwitch, timeline: Timeline, markers: TileMarkers): void {
  const menu = new ContextMenu(area);
  const gameEntries = (t: Tile): MenuEntry[] =>
    menuOptions(timeline.game, t).map((option) => ({
      label: option.label,
      select: () => timeline.push(option.command),
    }));
  const markerEntry = (t: Tile): MenuEntry => {
    const region = timeline.game.region;
    const label = markers.isMarked(region, t) ? "Unmark tile" : "Mark tile";
    return { label, select: () => markers.toggle(region, t) };
  };

  // OSRS acts on mouse down, not on release
  const onPointerDown = (event: PointerEvent) => {
    const t = tileAt(views, event);
    if (t === null) {
      return;
    }
    if (event.button === 0) {
      menu.close();
      // shift-click walks onto the tile instead of taking an item there, like a common menu swap
      if (event.shiftKey) {
        timeline.push({ type: "walk", target: t });
      } else {
        gameEntries(t)[0]?.select();
      }
    } else if (event.button === 2) {
      const bounds = area.getBoundingClientRect();
      const entries = event.shiftKey ? [...gameEntries(t), markerEntry(t)] : gameEntries(t);
      menu.open(entries, event.clientX - bounds.left, event.clientY - bounds.top);
    }
  };

  for (const canvas of area.querySelectorAll("canvas")) {
    canvas.addEventListener("pointermove", (event) => {
      views.hoveredTile = tileAt(views, event);
    });
    canvas.addEventListener("pointerleave", () => {
      views.hoveredTile = null;
    });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        views.active.zoom(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
      },
      { passive: false },
    );
  }
  // the game menu opens under the pointer on mouse down, so the browser's menu event lands on it rather than the canvas
  area.addEventListener("contextmenu", (event) => event.preventDefault());
}

function tileAt(views: ViewSwitch, event: MouseEvent): Tile | null {
  const bounds = views.active.canvas.getBoundingClientRect();
  return views.active.tileAt({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
}
