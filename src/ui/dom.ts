/** Returns the element matching the selector, or throws when the page is missing it. */
export function required<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`missing element ${selector}`);
  }
  return element;
}

// input types that take typed text, e.g. the plugins' number fields
const TYPED_INPUTS = new Set(["text", "number", "search", "email", "url", "tel", "password"]);

/** Returns whether the key event's target takes typing, so keyboard shortcuts leave it alone. */
export function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TYPED_INPUTS.has(target.type));
}

/** Returns a picker option. The text goes in as text, so it may come from script authors. */
export function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement("option");
  element.value = value;
  element.textContent = text;
  return element;
}

/** Returns a group of picker options, hidden while empty. */
export function optionGroup(label: string, options: readonly HTMLOptionElement[]): HTMLOptGroupElement {
  const element = document.createElement("optgroup");
  element.label = label;
  element.hidden = options.length === 0;
  element.append(...options);
  return element;
}

/** Restores whether the section is open from storage, and saves it whenever it opens or closes. */
export function persistOpen(section: HTMLDetailsElement, storage: Storage | null, key: string): void {
  section.open = savedFlag(storage, key) ?? section.open;
  section.addEventListener("toggle", () => saveFlag(storage, key, section.open));
}

/** Returns the saved on or off state, or null when there's none or the browser blocks storage. */
export function savedFlag(storage: Storage | null, key: string): boolean | null {
  try {
    const saved = storage?.getItem(key) ?? null;
    return saved === null ? null : saved === "true";
  } catch {
    return null;
  }
}

/** Saves an on or off state, which is lost after this visit when the browser blocks storage. */
export function saveFlag(storage: Storage | null, key: string, on: boolean): void {
  try {
    storage?.setItem(key, String(on));
  } catch {
    // kept for this visit only
  }
}

/** Returns the browser's local storage, or null when the browser blocks site data, which makes reading it throw. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
