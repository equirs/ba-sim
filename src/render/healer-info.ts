import type { Healer } from "../sim/healers/healer";
import { waveSeconds } from "../sim/schedule";
import type { TextRun } from "./runner-state";
import type { DisplayOptions } from "./view";

/** The debug toggles for what healers show beside their hitpoints. */
export type HealerInfoOptions = Pick<DisplayOptions, "showHealerNumbers" | "showPoisonCounts" | "showHealerDeathTimes">;

// the client's green for food counts, and the menu's orange for items
export const POISON_COUNT_COLOR = "#00ff00";
export const DEATH_TIME_COLOR = "#ff9040";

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
