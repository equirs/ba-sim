import type { Healer } from "../sim/penance/healers/healer";
import { waveSeconds } from "../sim/wave/schedule";
import type { DisplayOptions, HealerLabel } from "./view";
import type { TextRun } from "./text-run";

/** The debug options for what healers show beside their hitpoints. */
export type HealerInfoOptions = Pick<DisplayOptions, "healerLabel" | "showPoisonCounts" | "showHealerDeathTimes">;

// the client's green for food counts, and the menu's orange for items
export const POISON_COUNT_COLOR = "#00ff00";
export const DEATH_TIME_COLOR = "#ff9040";

/** Returns the healer's label, e.g. "3" for its index or "54s" for its spawn time, or null for no label. */
export function healerLabel(healer: Healer, label: HealerLabel): string | null {
  switch (label) {
    case "none":
      return null;
    case "index":
      return String(healer.id);
    case "spawn":
      return `${secondsText(healer.spawnedOn)}s`;
  }
}

// whole seconds without a decimal, e.g. "6" or "6.6"
function secondsText(tick: number): string {
  const tenths = Math.round(waveSeconds(tick) * 10);
  return tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);
}

/** Returns the wave time the healer dies of poison on, e.g. "61.2", or null if it outlives the poison. */
export function deathTime(healer: Healer, ticks: number): string | null {
  const tick = healer.naturalDeathTick(ticks);
  return tick === null ? null : waveSeconds(tick).toFixed(1);
}

/** Returns the poison count and death time the toggles show, as runs to join with spaces. Either may be left out. */
export function poisonRuns(healer: Healer, ticks: number, options: HealerInfoOptions): TextRun[] {
  const runs: TextRun[] = [];
  if (options.showPoisonCounts && healer.foodsEaten > 0) {
    runs.push({ text: String(healer.foodsEaten), color: POISON_COUNT_COLOR });
  }
  const time = options.showHealerDeathTimes ? deathTime(healer, ticks) : null;
  if (time !== null) {
    runs.push({ text: time, color: DEATH_TIME_COLOR });
  }
  return runs;
}

/** Returns the runs joined into one line, with a space between each. */
export function spaced(runs: readonly TextRun[]): TextRun[] {
  return runs.flatMap((run, i) => (i === 0 ? [run] : [{ text: " ", color: run.color }, run]));
}
