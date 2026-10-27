import type { CanvasRenderer } from "../render/canvas-renderer";
import type { Game } from "../sim/game";

const ZOOM_STEP = 1.1;

/** Turns canvas clicks into queued walk commands and tracks the hovered tile. */
export function bindCanvasInput(canvas: HTMLCanvasElement, game: Game, renderer: CanvasRenderer): void {
  const tileAt = (event: MouseEvent) => {
    const bounds = canvas.getBoundingClientRect();
    return renderer.camera.toTile({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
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
      game.queue({ type: "walk", target: tileAt(event) });
    }
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      renderer.camera.zoom(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    },
    { passive: false },
  );
}
