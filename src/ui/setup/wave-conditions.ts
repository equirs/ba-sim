import { ROLES } from "../../sim/game";
import type { GameOptions } from "../../sim/game-options";
import { roleLevel } from "../../sim/player/role-level";
import type { Timeline } from "../../timeline";
import { copyText, flashLabel, pastedText } from "../settings/clipboard";
import { required } from "../dom";
import { formatCalls } from "./forced-calls";
import { formatHealerLures } from "../plugins/healer-lures";
import type { RestartWave } from "./wave-restart";
import { formatMovements } from "../settings/settings-panel";

/**
 * Binds Export, which copies the last wave's conditions, and Import, which fills them into the settings and restarts.
 * The conditions are every setting that changes how a wave plays out, with the seed it rolled, so an imported wave plays
 * out the same given the same clicks.
 */
export function bindWaveConditions(root: HTMLElement, timeline: Timeline, restart: RestartWave): void {
  const exportButton = required<HTMLButtonElement>(root, "[data-conditions=export]");
  exportButton.addEventListener("click", () => void copyText(exportButton, () => JSON.stringify(timeline.settings)));
  const importButton = required<HTMLButtonElement>(root, "[data-conditions=import]");
  importButton.addEventListener("click", () => void importConditions(root, importButton, restart));
}

async function importConditions(root: HTMLElement, button: HTMLButtonElement, restart: RestartWave): Promise<void> {
  const text = await pastedText("Paste the wave's conditions");
  if (text === null) {
    return;
  }
  const options = parseConditions(text);
  if (options === null) {
    flashLabel(button, "Import failed");
    return;
  }
  writeOptions(root, options);
  void restart();
}

/** Sets the field of a setting, and fires its change event so it saves. */
export function writeSetting(root: HTMLElement, setting: string, value: string | boolean): void {
  const field = required<HTMLInputElement | HTMLSelectElement>(root, `[data-setting=${setting}]`);
  if (typeof value === "boolean") {
    (field as HTMLInputElement).checked = value;
  } else {
    field.value = value;
  }
  field.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Parses exported conditions, or returns null for text that isn't them. */
export function parseConditions(text: string): GameOptions | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { wave, seed, runnerMovements } = value as Record<string, unknown>;
  const valid = Number.isInteger(wave) && Number.isSafeInteger(seed) && Array.isArray(runnerMovements);
  return valid ? (value as GameOptions) : null;
}

// fills the fields the settings panel reads the wave's options from, and fires their change events so they save. A
// field the conditions leave out keeps its setting.
function writeOptions(root: HTMLElement, options: GameOptions): void {
  const set = (setting: string, value: string | boolean | undefined) => {
    if (value !== undefined) {
      writeSetting(root, setting, value);
    }
  };
  set("wave", String(options.wave));
  set("seed", String(options.seed));
  set("movements", formatMovements(options.runnerMovements));
  set("healer-lures", formatHealerLures(options.healerControl));
  set("healer-roam", options.healerControl?.all?.roam ?? "random");
  for (const role of ROLES) {
    set(`calls-${role}`, formatCalls(options.forcedCalls?.[role] ?? []));
  }
  set("level", String(options.defenderLevel));
  // conditions without these roles' levels were played at the highest
  for (const role of ["attacker", "collector", "healer"] as const) {
    set(`${role}-level`, String(roleLevel(options, role)));
  }
  set("egg-conversion", options.eggConversion ?? "level");
  set("hammer", options.hammerEquipped);
  set("bones-kit", options.bonesKit);
  // conditions without loadouts were played with the defaults
  set("attacker-loadouts", JSON.stringify(options.attackerLoadouts ?? {}));
  set("attackers-potted", options.attackersPotted);
  set("always-max-hit", options.alwaysMaxHit);
  set("spawn-runners", options.spawnRunners);
  set("spawn-healers", options.spawnHealers);
  set("spawn-combat", options.spawnCombatNpcs);
  set("pid-order", options.pidOrder);
  set("quick-start", options.quickStart);
  set("pretyped-wrong-pins", options.pretypedWrongPins?.toString());
}
