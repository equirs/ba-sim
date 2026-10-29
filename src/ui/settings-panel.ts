import type { DisplayOptions } from "../render/view";
import type { ViewSwitch } from "../render/view-switch";
import type { Timeline } from "../timeline";
import type { GameOptions } from "../sim/game";
import { recordWave } from "../sim/scripting/scripted-game";
import { required } from "./dom";
import { bindScriptSelect } from "./script-select";

// a runner without free movements, when listing each runner's
const NONE = "-";

export interface ViewSettings {
  readonly display: DisplayOptions;
  readonly views: ViewSwitch;
}

/**
 * Binds the wave settings, which apply on restart, and the view and overlay toggles, which apply at once. A restart with
 * a script picked plays the wave with it first, so the timeline can scrub through the whole wave.
 */
export function bindSettings(root: HTMLElement, timeline: Timeline, { display, views }: ViewSettings, onRestart: () => void): void {
  const threeD = required<HTMLInputElement>(root, "[data-setting=three-d]");
  const quality = required<HTMLInputElement>(root, "[data-setting=quality]");
  const calledFood = required<HTMLInputElement>(root, "[data-setting=called-food]");
  const runnerState = required<HTMLInputElement>(root, "[data-setting=runner-state]");
  const predictedPath = required<HTMLInputElement>(root, "[data-setting=predicted-path]");
  const npcTrueTiles = required<HTMLInputElement>(root, "[data-setting=npc-true-tiles]");
  const invertYaw = required<HTMLInputElement>(root, "[data-setting=invert-yaw]");
  const invertPitch = required<HTMLInputElement>(root, "[data-setting=invert-pitch]");
  const transparentChatbox = required<HTMLInputElement>(root, "[data-setting=transparent-chatbox]");
  const clickThroughChatbox = required<HTMLInputElement>(root, "[data-setting=click-through-chatbox]");
  const transparentSidePanel = required<HTMLInputElement>(root, "[data-setting=transparent-side-panel]");
  const syncView = () => {
    views.showThreeD(threeD.checked).catch((error: unknown) => {
      // e.g. a browser without WebGL
      console.error("The 3D view failed to start", error);
      threeD.checked = false;
    });
    display.showFoodQuality = quality.checked;
    display.highlightCalledFood = calledFood.checked;
    display.showRunnerState = runnerState.checked;
    display.showPredictedPath = predictedPath.checked;
    display.showNpcTrueTiles = npcTrueTiles.checked;
    display.invertYaw = invertYaw.checked;
    display.invertPitch = invertPitch.checked;
    display.transparentChatbox = transparentChatbox.checked;
    display.clickThroughChatbox = clickThroughChatbox.checked;
    display.transparentSidePanel = transparentSidePanel.checked;
  };
  const toggles = [threeD, quality, calledFood, runnerState, predictedPath, npcTrueTiles, invertYaw, invertPitch, transparentChatbox, clickThroughChatbox, transparentSidePanel];
  for (const toggle of toggles) {
    toggle.addEventListener("change", syncView);
  }
  syncView();
  const selectedScript = bindScriptSelect(root);
  const movements = required<HTMLInputElement>(root, "[data-setting=movements]");
  const movementsHint = movements.placeholder;
  required(root, "[data-setting=restart]").addEventListener("click", () => {
    const options = readOptions(root);
    const script = selectedScript();
    const recording = script === null ? null : recordWave(options, script);
    timeline.restart(options, recording);
    // a played-out wave shows the movements it rolled, so they can be typed back in
    movements.placeholder = recording?.allRunnersDead ? `rolled ${formatMovements(recording.runnerMovements)}` : movementsHint;
    onRestart();
  });
}

export function readOptions(root: HTMLElement): GameOptions {
  return {
    wave: Number(required<HTMLSelectElement>(root, "[data-setting=wave]").value),
    seed: readSeed(required<HTMLInputElement>(root, "[data-setting=seed]")),
    hammerEquipped: required<HTMLInputElement>(root, "[data-setting=hammer]").checked,
    defenderLevel: Number(required<HTMLSelectElement>(root, "[data-setting=level]").value),
    runnerMovements: parseMovements(required<HTMLInputElement>(root, "[data-setting=movements]").value),
  };
}

// a blank seed rolls a new one, shown in the placeholder so the wave can be replayed
function readSeed(input: HTMLInputElement): number {
  const typed = parseSeed(input.value);
  if (typed !== null) {
    return typed;
  }
  const seed = Date.now();
  input.placeholder = `random (last ${seed})`;
  return seed;
}

/** Parses a typed seed, or returns null for a blank or invalid one. */
export function parseSeed(text: string): number | null {
  const seed = Number(text.trim());
  return text.trim() !== "" && Number.isSafeInteger(seed) ? seed : null;
}

/** Parses forced movements like "s, ws, e" into one string of direction letters per runner. A "-" forces none. */
export function parseMovements(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((movements) => movements === NONE || movements.replace(/[^swe]/g, "").length > 0)
    .map((movements) => movements.replace(/[^swe]/g, ""));
}

/** Writes runners' movements the way {@link parseMovements} reads them, leaving out runners without any at the end. */
export function formatMovements(movements: readonly string[]): string {
  let end = movements.length;
  while (end > 0 && movements[end - 1] === "") {
    end--;
  }
  return movements
    .slice(0, end)
    .map((runner) => (runner === "" ? NONE : runner))
    .join(", ");
}
