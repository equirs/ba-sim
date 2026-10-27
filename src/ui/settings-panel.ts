import type { CanvasRenderer } from "../render/canvas-renderer";
import type { Timeline } from "../timeline";
import type { GameOptions } from "../sim/game";
import { required } from "./dom";

/** Binds the wave settings, which apply on restart, and the overlay toggles, which apply at once. */
export function bindSettings(
  root: HTMLElement,
  timeline: Timeline,
  renderer: CanvasRenderer,
  onRestart: () => void,
): void {
  const quality = required<HTMLInputElement>(root, "[data-setting=quality]");
  const runnerState = required<HTMLInputElement>(root, "[data-setting=runner-state]");
  const predictedPath = required<HTMLInputElement>(root, "[data-setting=predicted-path]");
  const syncOverlays = () => {
    renderer.showFoodQuality = quality.checked;
    renderer.showRunnerState = runnerState.checked;
    renderer.showPredictedPath = predictedPath.checked;
  };
  for (const toggle of [quality, runnerState, predictedPath]) {
    toggle.addEventListener("change", syncOverlays);
  }
  syncOverlays();
  required(root, "[data-setting=restart]").addEventListener("click", () => {
    timeline.restart(readOptions(root));
    onRestart();
  });
}

export function readOptions(root: HTMLElement): GameOptions {
  return {
    wave: Number(required<HTMLSelectElement>(root, "[data-setting=wave]").value),
    seed: Date.now(),
    hammerEquipped: required<HTMLInputElement>(root, "[data-setting=hammer]").checked,
    defenderLevel: Number(required<HTMLSelectElement>(root, "[data-setting=level]").value),
    runnerMovements: parseMovements(required<HTMLInputElement>(root, "[data-setting=movements]").value),
  };
}

/** Parses forced movements like "s, ws, e" into one string of direction letters per runner. */
export function parseMovements(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,]+/)
    .map((movements) => movements.replace(/[^swe]/g, ""))
    .filter((movements) => movements.length > 0);
}
