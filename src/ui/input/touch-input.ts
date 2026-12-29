import type { Point } from "../../render/camera";
import type { ViewInput } from "./input";
import type { ViewInputParts } from "./input-parts";
import { TouchGestures, type TouchActions } from "./touch-gestures";

const LEFT = 0;
const RIGHT = 2;
// a light tick, like the mobile client's
const MENU_VIBRATION_MS = 10;

/** Binds a canvas's touches to the actions a mouse does there, and to its camera. */
export function bindTouch(canvas: HTMLCanvasElement, input: ViewInput, parts: ViewInputParts): void {
  const gestures = new TouchGestures(touchActions(input, parts));
  const listen = (type: "pointerdown" | "pointermove" | "pointerup", act: "down" | "move" | "up") =>
    canvas.addEventListener(type, (event) => {
      if (event.pointerType === "touch") {
        const { point, time } = input.pressOf(event);
        gestures[act](event.pointerId, point, time);
      }
    });
  listen("pointerdown", "down");
  listen("pointermove", "move");
  listen("pointerup", "up");
  canvas.addEventListener("pointercancel", () => gestures.cancel());
}

function touchActions(input: ViewInput, { gui, views }: ViewInputParts): TouchActions {
  const left = (point: Point, time: number) => ({ point, button: LEFT, shift: false, time });
  return {
    isMenuOpen: () => gui.menu.isOpen,
    hover: (point) => input.pointAt(point),
    tap: (point, time) => {
      input.press(left(point, time));
      input.release(left(point, time));
    },
    // the loadout window has no right clicks
    longPress: (point, time) => {
      if (gui.loadout !== null) {
        return false;
      }
      input.press({ ...left(point, time), button: RIGHT });
      if (gui.menu.isOpen) {
        vibrate(MENU_VIBRATION_MS);
      }
      return true;
    },
    grab: (point) => gui.loadout === null && gui.pressChatScrollbar(point, performance.now()),
    pickUp: (point, time) => input.hold(left(point, time)),
    carry: (point, time) => {
      input.pointAt(point);
      input.drag(point, time);
    },
    drop: (point, time) => input.release(left(point, time)),
    cancelHold: () => {
      gui.drag.cancel();
      gui.chat.scroll.release();
      gui.loadout?.cancel();
    },
    // a drag on the minimap does nothing, since a scroll there zooms it
    scroll: (point, notches) => gui.minimapTileAt(point) !== null || gui.scroll(point, notches),
    dragCamera: (dx, dy) => views.active.dragCamera(dx, dy),
    magnify: (factor) => views.active.magnify(factor),
  };
}

// some browsers can't vibrate (e.g. Firefox and Safari)
function vibrate(ms: number): void {
  if ("vibrate" in navigator) {
    navigator.vibrate(ms);
  }
}
