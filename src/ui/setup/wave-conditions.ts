import { ROLES } from "../../sim/game";
import type { Timeline } from "../../timeline";
import { copyText, flashLabel, pastedText } from "../settings/clipboard";
import { required } from "../dom";
import { formatConditions, parseConditions, type Conditions } from "./default-conditions";
import { formatCalls } from "./forced-calls";
import { formatHealerLures } from "../plugins/healer-lures";
import type { RestartWave } from "./wave-restart";
import { formatMovements } from "../settings/settings-panel";

/** Marks the section's title while any of its fields differs from a fresh page's. */
export function bindConditionsMark(section: HTMLElement): void {
  const title = required(section, "summary");
  const fields = [...section.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-setting]")];
  const sync = () => title.toggleAttribute("data-filled", fields.some(isChanged));
  section.addEventListener("input", sync);
  section.addEventListener("change", sync);
  sync();
}

function isChanged(field: HTMLInputElement | HTMLSelectElement): boolean {
  return field instanceof HTMLSelectElement
    ? !field.selectedOptions[0]?.defaultSelected
    : field.value.trim() !== field.defaultValue;
}

/**
 * Binds Export, which copies the last wave's conditions, and Import, which fills them into the settings and restarts.
 * The conditions are every setting that changes how a wave plays out, with the seed it rolled, so an imported wave plays
 * out the same given the same clicks. The copy leaves out the defaults, which Import resets.
 */
export function bindWaveConditions(root: HTMLElement, timeline: Timeline, restart: RestartWave): void {
  const exportButton = required<HTMLButtonElement>(root, "[data-conditions=export]");
  exportButton.addEventListener("click", () => void copyText(exportButton, () => formatConditions(timeline.settings)));
  const importButton = required<HTMLButtonElement>(root, "[data-conditions=import]");
  importButton.addEventListener("click", () => void importConditions(root, importButton, restart));
}

async function importConditions(root: HTMLElement, button: HTMLButtonElement, restart: RestartWave): Promise<void> {
  const text = await pastedText("Paste the wave's conditions");
  if (text === null) {
    return;
  }
  const conditions = parseConditions(text);
  if (conditions === null) {
    flashLabel(button, "Import failed");
    return;
  }
  writeConditions(root, conditions);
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

// fills the fields the settings panel reads the wave's options from, and fires their change events so they save
function writeConditions(root: HTMLElement, conditions: Conditions): void {
  const set = (setting: string, value: string | boolean) => writeSetting(root, setting, value);
  set("wave", String(conditions.wave));
  set("seed", String(conditions.seed));
  set("movements", formatMovements(conditions.runnerMovements));
  set("healer-lures", formatHealerLures(conditions.healerControl));
  set("healer-roam", conditions.healerControl.all?.roam ?? "random");
  for (const role of ROLES) {
    set(`calls-${role}`, formatCalls(conditions.forcedCalls[role] ?? []));
  }
  set("attacker-level", String(conditions.attackerLevel));
  set("collector-level", String(conditions.collectorLevel));
  set("level", String(conditions.defenderLevel));
  set("healer-level", String(conditions.healerLevel));
  set("egg-conversion", conditions.eggConversion);
  set("hammer", conditions.hammerEquipped);
  set("bones-kit", conditions.bonesKit);
  set("attacker-loadouts", JSON.stringify(conditions.attackerLoadouts));
  set("attackers-potted", conditions.attackersPotted);
  set("always-max-hit", conditions.alwaysMaxHit);
  set("spawn-runners", conditions.spawnRunners);
  set("spawn-healers", conditions.spawnHealers);
  set("spawn-combat", conditions.spawnCombatNpcs);
  set("pid-order", conditions.pidOrder);
  set("quick-start", conditions.quickStart);
  set("pretyped-wrong-pins", String(conditions.pretypedWrongPins));
}
