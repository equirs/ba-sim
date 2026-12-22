import { DEFAULT_METRONOMES, MAX_VOLUME, type MetronomeOptions } from "../../metronome/metronomes";
import type { DisplayOptions } from "../../render/view";
import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

const MAX_COLORS = 10;
const MIN_COLORS = 2;
const MIN_BOX_SIZE = 16;

/**
 * Binds the Metronomes entry's settings to the display options, and shows only the color fields its number of colors
 * uses. A blank or out of range number falls back on the plugin's default or its limits.
 */
export function bindMetronomeSettings(root: HTMLElement, display: DisplayOptions): void {
  const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
  const enabled = field("plugin-metronomes");
  const sound = field("metronome-sound");
  const tickCount = field("metronome-tick-count");
  const tickVolume = field("metronome-tick-volume");
  const tockVolume = field("metronome-tock-volume");
  const visual = field("visual-metronome");
  const visualTickCount = field("visual-metronome-tick-count");
  const boxSize = field("visual-metronome-box-size");
  const showTick = field("visual-metronome-show-tick");
  const numberColor = field("visual-metronome-number-color");
  const colorCount = field("visual-metronome-colors");
  const colors = Array.from({ length: MAX_COLORS }, (_, i) => field(`metronome-color-${i + 1}`));
  const sync = () => {
    const defaults = DEFAULT_METRONOMES;
    const count = clamp(whole(colorCount, defaults.visual.colors.length), MIN_COLORS, MAX_COLORS);
    colors.forEach((input, i) => (input.closest<HTMLElement>("[data-metronome-color]")!.hidden = i >= count));
    const options: MetronomeOptions = {
      enabled: isPluginOn(enabled),
      sound: sound.checked,
      tickCount: Math.max(whole(tickCount, defaults.tickCount), 0),
      tickVolume: clamp(whole(tickVolume, defaults.tickVolume), 0, MAX_VOLUME),
      tockVolume: clamp(whole(tockVolume, defaults.tockVolume), 0, MAX_VOLUME),
      visual: {
        enabled: visual.checked,
        tickCount: Math.max(whole(visualTickCount, defaults.visual.tickCount), 1),
        boxSize: Math.max(whole(boxSize, defaults.visual.boxSize), MIN_BOX_SIZE),
        showTick: showTick.checked,
        numberColor: numberColor.value,
        colors: colors.slice(0, count).map((input) => input.value),
      },
    };
    display.metronomes = options;
  };
  for (const input of [enabled, sound, tickCount, tickVolume, tockVolume, visual, visualTickCount, boxSize, showTick]) {
    input.addEventListener("change", sync);
  }
  for (const input of [numberColor, colorCount, ...colors]) {
    input.addEventListener("input", sync);
    input.addEventListener("change", sync);
  }
  sync();
}

function whole(input: HTMLInputElement, fallback: number): number {
  const value = input.valueAsNumber;
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
