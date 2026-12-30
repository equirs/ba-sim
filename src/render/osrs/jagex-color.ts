/*
 * Ported from RuneLite's JagexColor, under this license:
 *
 * Copyright (c) 2016-2017, Adam <Adam@sigterm.info>
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice, this
 *    list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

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
