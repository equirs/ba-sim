// Ported from RuneLite's JagexColor (BSD 2-Clause, Copyright (c) 2016-2017, Adam <Adam@sigterm.info>)

/** The client's brightness settings, as the power applied to each channel. Lower is brighter. */
export const BRIGHTNESS = { max: 0.6, high: 0.7, low: 0.8, min: 0.9 } as const;

const HUE_OFFSET = 0.5 / 64;
const SATURATION_OFFSET = 0.5 / 8;

/**
 * Returns the 0xRRGGBB color of a packed 16-bit HSL color (6 bits hue, 3 saturation, 7 luminance) at a brightness,
 * as the client computes it.
 */
export function hslToRgb(hsl: number, brightness: number): number {
  const hue = ((hsl >> 10) & 63) / 64 + HUE_OFFSET;
  const saturation = ((hsl >> 7) & 7) / 8 + SATURATION_OFFSET;
  const luminance = (hsl & 127) / 128;
  const chroma = (1 - Math.abs(2 * luminance - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue * 6) % 2) - 1));
  const lightness = luminance - chroma / 2;
  const [r, g, b] = addHue(Math.trunc(hue * 6), chroma, x).map((channel) => channel + lightness) as [
    number,
    number,
    number,
  ];
  const rgb = adjustForBrightness(
    (Math.trunc(r * 256) << 16) | (Math.trunc(g * 256) << 8) | Math.trunc(b * 256),
    brightness,
  );
  return rgb === 0 ? 1 : rgb;
}

// each sixth of the hue wheel adds the chroma and the second-largest component to different channels
function addHue(sextant: number, chroma: number, x: number): [number, number, number] {
  switch (sextant) {
    case 0:
      return [chroma, x, 0];
    case 1:
      return [x, chroma, 0];
    case 2:
      return [0, chroma, x];
    case 3:
      return [0, x, chroma];
    case 4:
      return [x, 0, chroma];
    default:
      return [chroma, 0, x];
  }
}

function adjustForBrightness(rgb: number, brightness: number): number {
  const channel = (value: number) => Math.trunc(Math.pow(value / 256, brightness) * 256);
  return (channel(rgb >> 16) << 16) | (channel((rgb >> 8) & 255) << 8) | channel(rgb & 255);
}
