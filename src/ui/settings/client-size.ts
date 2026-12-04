import { required } from "../dom";

interface SideBounds {
  readonly min: number;
  readonly max: number;
}

// the bounds RuneLite applies to its game size setting
export const CLIENT_WIDTH: SideBounds = { min: 765, max: 7680 };
export const CLIENT_HEIGHT: SideBounds = { min: 503, max: 2160 };

/** Parses a typed client width or height, clamped to its bounds. Returns null for a blank or invalid one. */
export function parseClientSide(text: string, { min, max }: SideBounds): number | null {
  const side = Math.round(Number(text.trim()));
  return text.trim() === "" || !Number.isFinite(side) ? null : Math.min(Math.max(side, min), max);
}

/**
 * Sizes the view from the client size settings, where a blank side fits the window. The view keeps the minimum size
 * either way, and its wrapper scrolls when the window is smaller.
 */
export function bindClientSize(root: HTMLElement, view: HTMLElement): void {
  view.style.minWidth = `${CLIENT_WIDTH.min}px`;
  view.style.minHeight = `${CLIENT_HEIGHT.min}px`;
  bindSide(required<HTMLInputElement>(root, "[data-setting=client-width]"), CLIENT_WIDTH, (css) => {
    view.style.width = css;
  });
  bindSide(required<HTMLInputElement>(root, "[data-setting=client-height]"), CLIENT_HEIGHT, (css) => {
    view.style.height = css;
  });
}

function bindSide(input: HTMLInputElement, bounds: SideBounds, setSide: (css: string) => void): void {
  const sync = () => {
    const side = parseClientSide(input.value, bounds);
    // shows the size in use (e.g. 765 after typing 400)
    input.value = side === null ? "" : String(side);
    setSide(side === null ? "" : `${side}px`);
  };
  input.addEventListener("change", sync);
  sync();
}
