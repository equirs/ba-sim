import type { CanvasRenderer } from "../render/canvas-renderer";
import type { Session } from "../session";
import { ContextMenu } from "./context-menu";
import { menuOptions } from "./menu-options";

const ZOOM_STEP = 1.1;

/** Turns canvas clicks into queued commands, with OSRS left-click and right-click menu behavior. */
export function bindCanvasInput(canvas: HTMLCanvasElement, session: Session, renderer: CanvasRenderer): void {
  const menu = new ContextMenu(canvas.parentElement ?? document.body, (option) => session.input.push(option.command));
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
    const options = menuOptions(session.game, tileAt(event));
    if (event.button === 0) {
      menu.close();
      session.input.push(options[0]!.command);
    } else if (event.button === 2) {
      const bounds = canvas.getBoundingClientRect();
      menu.open(options, event.clientX - bounds.left, event.clientY - bounds.top);
    }
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      renderer.camera.zoom(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    },
    { passive: false },
  );
}
