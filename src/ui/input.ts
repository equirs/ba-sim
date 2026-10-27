import type { TileMarkers } from "../markers/tile-markers";
import type { CanvasRenderer } from "../render/canvas-renderer";
import type { Timeline } from "../timeline";
import type { Tile } from "../sim/tile";
import { ContextMenu, type MenuEntry } from "./context-menu";
import { menuOptions } from "./menu-options";

const ZOOM_STEP = 1.1;

/**
 * Turns canvas clicks into queued commands, with OSRS left-click and right-click menu behavior. Shift makes a left-click
 * walk, and adds RuneLite's "Mark tile" option to the right-click menu.
 */
export function bindCanvasInput(
  canvas: HTMLCanvasElement,
  timeline: Timeline,
  renderer: CanvasRenderer,
  markers: TileMarkers,
): void {
  const area = canvas.parentElement ?? document.body;
  const menu = new ContextMenu(area);
  const tileAt = (event: MouseEvent) => {
    const bounds = canvas.getBoundingClientRect();
    return renderer.camera.toTile({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
  };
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

  canvas.addEventListener("pointermove", (event) => {
    renderer.hoveredTile = tileAt(event);
  });
  canvas.addEventListener("pointerleave", () => {
    renderer.hoveredTile = null;
  });
  // OSRS acts on mouse down, not on release
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === 0) {
      menu.close();
      const t = tileAt(event);
      // shift-click walks onto the tile instead of taking an item there, like a common menu swap
      if (event.shiftKey) {
        timeline.push({ type: "walk", target: t });
      } else {
        gameEntries(t)[0]?.select();
      }
    } else if (event.button === 2) {
      const bounds = canvas.getBoundingClientRect();
      const t = tileAt(event);
      const entries = event.shiftKey ? [...gameEntries(t), markerEntry(t)] : gameEntries(t);
      menu.open(entries, event.clientX - bounds.left, event.clientY - bounds.top);
    }
  });
  // the game menu opens under the pointer on mouse down, so the browser's menu event lands on it rather than the canvas
  area.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      renderer.camera.zoom(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    },
    { passive: false },
  );
}
