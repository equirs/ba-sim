import type { ImportedPreset, PresetMatch } from "../../markers/ba-tiles";
import { PRESETS, presetKey, presetOfKey } from "../../strategies/catalog";
import { option } from "../dom";

const ANY = "any";
const SKIP = "skip";

/**
 * Asks which of the sim's presets each imported BA Tiles preset belongs to. Returns the matches by the imported preset's
 * id, or null when canceled.
 */
export function askPresetMatches(presets: readonly ImportedPreset[]): Promise<Map<string, PresetMatch> | null> {
  const pickers = presets.map((preset) => ({ preset, select: matchSelect(preset.wave) }));
  const dialog = document.createElement("dialog");
  dialog.className = "dialog preset-matches";
  const form = document.createElement("form");
  form.method = "dialog";
  const intro = document.createElement("p");
  intro.textContent = "The sim doesn't have these BA Tiles presets. Pick which of its presets shows each one's tiles.";
  const rows = document.createElement("div");
  rows.className = "preset-matches__rows";
  rows.append(...pickers.map(({ preset, select }) => row(preset, select)));
  const buttons = document.createElement("div");
  buttons.className = "panel__buttons";
  // Enter submits with a form's first submit button
  buttons.append(button("Import", "import"), button("Cancel", ""));
  form.append(intro, rows, buttons);
  dialog.append(form);
  // keeps the page's shortcuts from playing the wave behind the dialog
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      const matches = pickers.map(({ preset, select }) => [preset.id, matchOf(select.value)] as const);
      resolve(dialog.returnValue === "import" ? new Map(matches) : null);
    });
  });
}

function matchSelect(wave: number): HTMLSelectElement {
  const select = document.createElement("select");
  const offered = PRESETS.filter((preset) => preset.wave === wave);
  select.append(
    option(ANY, "Any preset"),
    ...offered.map((preset) => option(presetKey(preset), preset.name)),
    option(SKIP, "Skip"),
  );
  return select;
}

function matchOf(value: string): PresetMatch {
  return value === ANY || value === SKIP ? value : (presetOfKey(value) ?? SKIP);
}

function row({ name, wave, role, markers }: ImportedPreset, select: HTMLSelectElement): HTMLLabelElement {
  const text = document.createElement("span");
  text.className = "panel__label";
  text.textContent = `Wave ${wave} ${role}: ${name} (${markers.length} ${markers.length === 1 ? "tile" : "tiles"})`;
  const label = document.createElement("label");
  label.className = "panel__row";
  label.append(text, select);
  return label;
}

function button(text: string, value: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.className = "button";
  element.value = value;
  element.textContent = text;
  return element;
}
