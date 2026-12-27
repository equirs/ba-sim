import { bindNumberLimits } from "./number-limits";
import { watchKey } from "../../script-library/storage-events";

const STORAGE_KEY = "ba-sim.settings";

/** A checkbox's checked state, or a text field's or picker's value. */
type SavedValue = string | boolean;

type SettingField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The change event of a field set to what another window saved. */
export class SyncedChange extends Event {
  constructor() {
    super("change", { bubbles: true });
  }
}

/**
 * Restores the setting fields under the root from storage, then saves them all whenever one changes. A typed number
 * snaps within its field's limits before it saves. Settings another window saves (e.g. the script editor's wave)
 * apply as if picked here.
 */
export function persistSettings(root: HTMLElement, storage: Storage | null): void {
  const fields = [
    ...root.querySelectorAll<SettingField>("input[data-setting], select[data-setting], textarea[data-setting]"),
  ];
  restoreFields(fields, savedSettings(storage));
  const current = () => JSON.stringify(Object.fromEntries(fields.map((f) => [f.dataset.setting, valueOf(f)])));
  const save = (event: Event) => {
    if (!(event instanceof SyncedChange)) {
      write(storage, current());
    }
  };
  bindNumberLimits(root);
  // the root hears events after the fields' own listeners, which can change other fields (e.g. a script sets the wave)
  root.addEventListener("input", save);
  root.addEventListener("change", save);
  watchSettings(() => {
    // every field is restored before any change event, since listeners read other fields
    const changed = restoreFields(fields, savedSettings(storage));
    changed.forEach((field) => field.dispatchEvent(new SyncedChange()));
    // saves only what listeners changed, since saving the same settings back could undo the other window's next change
    if (changed.length > 0 && current() !== read(storage)) {
      write(storage, current());
    }
  });
}

/** Saves settings from another window, keeping the rest, e.g. `{ wave: "9" }`. */
export function saveSettings(storage: Storage | null, settings: Record<string, SavedValue>): void {
  write(storage, JSON.stringify({ ...savedSettings(storage), ...settings }));
}

/** Returns the saved settings by their `data-setting` name, e.g. "wave". */
export function savedSettings(storage: Storage | null): Record<string, SavedValue> {
  return parseSaved(read(storage));
}

/** Calls the listener when another window saves settings. */
export function watchSettings(listener: () => void): void {
  watchKey(STORAGE_KEY, listener);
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

// returns the fields whose value changed
function restoreFields(fields: readonly SettingField[], saved: Record<string, SavedValue>): SettingField[] {
  return fields.filter((field) => {
    const value = saved[field.dataset.setting!];
    const before = valueOf(field);
    if (value !== undefined) {
      restore(field, value);
    }
    return valueOf(field) !== before;
  });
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
