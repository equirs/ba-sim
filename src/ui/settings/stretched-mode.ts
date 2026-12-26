import { required } from "../dom";
import { isPluginOn } from "../plugins/plugin-switches";
import { bindClientPosition, positionMargins } from "./client-position";
import { bindClientSizeInputs, CLIENT_HEIGHT, CLIENT_WIDTH, type ClientSize, type ClientSizing } from "./client-size";

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The Stretched Mode plugin's settings. */
export interface StretchOptions {
  readonly keepAspectRatio: boolean;
  readonly integerScaling: boolean;
  /** How much smaller the game draws before it's stretched, in percent. */
  readonly scalingFactor: number;
}

/**
 * Returns the size the game draws at and the size it's stretched to in a parent of the given size. A blank client side
 * is the parent's shrunk by the scaling factor, but never below the fixed client, as RuneLite's stretched mode does in
 * resizable mode. A set one is drawn at as is, or caps the shrunk one with "max" sizing.
 */
export function stretchedSizes(
  parent: Size,
  client: ClientSize,
  options: StretchOptions,
): { real: Size; stretched: Size } {
  const factor = 1 + Math.max(0, options.scalingFactor) / 100;
  let shrunk = scaled(parent, factor);
  if (shrunk.width < CLIENT_WIDTH.min || shrunk.height < CLIENT_HEIGHT.min) {
    shrunk = scaled(parent, Math.min(parent.width / CLIENT_WIDTH.min, parent.height / CLIENT_HEIGHT.min));
  }
  const drawn = (set: number | null, fit: number) =>
    set === null ? fit : client.sizing === "max" ? Math.min(set, fit) : set;
  const real = { width: drawn(client.width, shrunk.width), height: drawn(client.height, shrunk.height) };
  let { width, height } = parent;
  if (options.keepAspectRatio) {
    const ratio = real.width / real.height;
    const ratioWidth = Math.trunc(height * ratio);
    if (ratioWidth > width) {
      height = Math.trunc(width / ratio);
    } else {
      width = ratioWidth;
    }
  }
  if (options.integerScaling) {
    width = width > real.width ? width - (width % real.width) : width;
    height = height > real.height ? height - (height % real.height) : height;
  }
  return { real, stretched: { width, height } };
}

function scaled({ width, height }: Size, factor: number): Size {
  return { width: Math.trunc(width / factor), height: Math.trunc(height / factor) };
}

// a blank string keeps the stylesheet's full size
function frameSide(side: number | null, sizing: ClientSizing): string {
  if (side === null) {
    return "";
  }
  return sizing === "max" ? `min(100%, ${side}px)` : `${side}px`;
}

/**
 * Sizes and places the client's area. Without Stretched Mode the area takes the client size. In a smaller window it
 * shrinks with "max" sizing, and otherwise its wrapper scrolls. With Stretched Mode, the area fits the window and the
 * view draws at the client size, scaled by CSS to fill it. "Increased performance mode" scales canvases by nearest
 * neighbor. The area is never smaller than the fixed client.
 */
export function bindClientArea(root: HTMLElement, frame: HTMLElement, view: HTMLElement): void {
  const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
  const [enabled, aspect, fast, integer, factor] = [
    "plugin-stretched-mode",
    "stretched-keep-aspect-ratio",
    "stretched-increased-performance",
    "stretched-integer-scaling",
    "stretched-scaling-factor",
  ].map(field) as [HTMLInputElement, HTMLInputElement, HTMLInputElement, HTMLInputElement, HTMLInputElement];
  frame.style.minWidth = `${CLIENT_WIDTH.min}px`;
  frame.style.minHeight = `${CLIENT_HEIGHT.min}px`;
  const sync = () => {
    const on = isPluginOn(enabled);
    const client = clientSize();
    const position = clientPosition();
    frame.style.margin = positionMargins(position);
    frame.style.width = on ? "" : frameSide(client.width, client.sizing);
    frame.style.height = on ? "" : frameSide(client.height, client.sizing);
    view.classList.toggle("view--stretched", on);
    view.classList.toggle("view--pixelated", on && fast.checked);
    if (!on) {
      ["width", "height", "left", "top", "transform"].forEach((name) => view.style.removeProperty(name));
      return;
    }
    const parent = { width: frame.clientWidth, height: frame.clientHeight };
    const options = {
      keepAspectRatio: aspect.checked,
      integerScaling: integer.checked,
      scalingFactor: factor.valueAsNumber || 0,
    };
    const { real, stretched } = stretchedSizes(parent, client, options);
    view.style.width = `${real.width}px`;
    view.style.height = `${real.height}px`;
    // whole pixels, so the view stays sharp
    view.style.left = `${Math.round((parent.width - stretched.width) * position.x)}px`;
    view.style.top = `${Math.round((parent.height - stretched.height) * position.y)}px`;
    view.style.transform = `scale(${stretched.width / real.width}, ${stretched.height / real.height})`;
  };
  // the inputs only call back on a change, once sync can read them
  const clientSize = bindClientSizeInputs(root, () => sync());
  const clientPosition = bindClientPosition(root, () => sync());
  for (const input of [enabled, aspect, fast, integer, factor]) {
    input.addEventListener("change", sync);
  }
  new ResizeObserver(sync).observe(frame);
  sync();
}
