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

/** The client size settings, where null fits the window. */
export interface ClientSize {
  readonly width: number | null;
  readonly height: number | null;
}

/**
 * Binds the client size inputs, showing each side in use (e.g. 765 after typing 400). Returns a reader of the sizes,
 * and calls back on each change after the first read.
 */
export function bindClientSizeInputs(root: HTMLElement, onChange: () => void): () => ClientSize {
  const width = required<HTMLInputElement>(root, "[data-setting=client-width]");
  const height = required<HTMLInputElement>(root, "[data-setting=client-height]");
  const read = (): ClientSize => ({
    width: parseClientSide(width.value, CLIENT_WIDTH),
    height: parseClientSide(height.value, CLIENT_HEIGHT),
  });
  const normalize = () => {
    const size = read();
    width.value = size.width === null ? "" : String(size.width);
    height.value = size.height === null ? "" : String(size.height);
  };
  for (const input of [width, height]) {
    input.addEventListener("change", () => {
      normalize();
      onChange();
    });
  }
  normalize();
  return read;
}
