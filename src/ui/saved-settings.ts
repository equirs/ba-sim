const STORAGE_KEY = "ba-sim.settings";

/** A checkbox's checked state, or a text field's or picker's value. */
type SavedValue = string | boolean;

type SettingField = HTMLInputElement | HTMLSelectElement;

/** Restores the setting fields under the root from storage, then saves them all whenever one changes. */
export function persistSettings(root: HTMLElement, storage: Storage | null): void {
  const fields = [...root.querySelectorAll<SettingField>("input[data-setting], select[data-setting]")];
  const saved = savedSettings(storage);
  for (const field of fields) {
    const value = saved[field.dataset.setting!];
    if (value !== undefined) {
      restore(field, value);
    }
  }
  const save = () =>
    write(storage, JSON.stringify(Object.fromEntries(fields.map((f) => [f.dataset.setting, valueOf(f)]))));
  // the root hears events after the fields' own listeners, which can change other fields (e.g. a script sets the wave)
  root.addEventListener("input", save);
  root.addEventListener("change", save);
}

/** Returns the saved settings by their `data-setting` name, e.g. "wave". */
export function savedSettings(storage: Storage | null): Record<string, SavedValue> {
  return parseSaved(read(storage));
}

/** Parses saved settings, dropping anything that isn't a string or boolean. */
export function parseSaved(json: string | null): Record<string, SavedValue> {
  try {
    const value: unknown = JSON.parse(json ?? "{}");
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, SavedValue] =>
        ["string", "boolean"].includes(typeof entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

function isCheckbox(field: SettingField): field is HTMLInputElement {
  return field instanceof HTMLInputElement && field.type === "checkbox";
}

function valueOf(field: SettingField): SavedValue {
  return isCheckbox(field) ? field.checked : field.value;
}

function restore(field: SettingField, value: SavedValue): void {
  if (isCheckbox(field)) {
    if (typeof value === "boolean") {
      field.checked = value;
    }
  } else if (typeof value === "string" && offers(field, value)) {
    field.value = value;
  }
}

// a picker keeps its default when the saved choice is gone (e.g. a removed script)
function offers(field: SettingField, value: string): boolean {
  return !(field instanceof HTMLSelectElement) || [...field.options].some((option) => option.value === value);
}

// storage can be blocked or full; settings then last only for this visit
function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function write(storage: Storage | null, json: string): void {
  try {
    storage?.setItem(STORAGE_KEY, json);
  } catch {
    // keep the settings for this visit
  }
}
