import type { Rgba } from "../render/view";

const ARGB = /^[0-9a-fA-F]{8}$/;

/** Returns whether the text is a color in RuneLite's "#AARRGGBB". */
export function isArgb(text: string): boolean {
  return ARGB.test(text.replace("#", ""));
}

/** Returns "#AARRGGBB" from a "#rrggbb" color and an alpha from 0 to 255. */
export function argbOf(rgb: string, alpha: number): string {
  const hex = alpha.toString(16).padStart(2, "0");
  return `#${hex}${rgb.slice(1)}`.toUpperCase();
}

/** Returns a marker's color as "#rrggbb", without its alpha, e.g. for 3D materials. */
export function opaqueColor(argb: string): string {
  return isArgb(argb) ? `#${argb.replace("#", "").slice(2)}` : "#ffff00";
}

/** Returns a marker's alpha from 0 to 255. */
export function alphaOf(argb: string): number {
  return isArgb(argb) ? parseInt(argb.replace("#", "").slice(0, 2), 16) : 255;
}

/** Converts RuneLite's "#AARRGGBB" to a CSS color. */
export function cssColor(argb: string): string {
  return isArgb(argb) ? rgbaCss(rgbaOf(argb)) : "#ffff00";
}

export function rgbaCss({ r, g, b, a }: Rgba): string {
  return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
}

/** Returns RuneLite's "#AARRGGBB" as channels. */
export function rgbaOf(argb: string): Rgba {
  const hex = opaqueColor(argb).slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  return { r, g, b, a: alphaOf(argb) };
}
