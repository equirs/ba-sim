import type { SideTab } from "../../gui/tabs/side-panel-layout";
import { option, required } from "../dom";

/** The tabs that take a function key, with the key each starts on. */
const TAB_KEYS = [
  { setting: "key-inventory", tab: "inventory", key: "F1" },
  { setting: "key-equipment", tab: "equipment", key: "F2" },
  { setting: "key-prayer", tab: "prayer", key: "F3" },
  { setting: "key-spellbook", tab: "spellbook", key: "F4" },
  { setting: "key-combat", tab: "combat", key: "F5" },
  { setting: "key-emotes", tab: "emotes", key: "F6" },
  { setting: "key-account", tab: "account", key: "F7" },
] as const;

const NO_KEY = "none";
const FUNCTION_KEYS = Array.from({ length: 12 }, (_, i) => `F${i + 1}`);

/** Returns whether the key is a bare function key, which the page keeps from the browser (e.g. F5's reload). */
export function isFunctionKey(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey">): boolean {
  return FUNCTION_KEYS.includes(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey;
}

/**
 * Lets the settings bind function keys to side panel tabs, and opens the tab bound to a pressed key. Options must exist
 * before saved settings are restored, so this is built first.
 */
export class TabKeys {
  private readonly selects: readonly HTMLSelectElement[];
  private listener: (tab: SideTab) => void = () => {};

  constructor(root: HTMLElement) {
    this.selects = TAB_KEYS.map(({ setting, key }) => {
      const select = required<HTMLSelectElement>(root, `[data-setting=${setting}]`);
      select.replaceChildren(option(NO_KEY, "None"), ...FUNCTION_KEYS.map((name) => option(name, name)));
      select.value = key;
      select.addEventListener("change", () => this.freeKey(select));
      return select;
    });
    for (const type of ["keydown", "keyup"] as const) {
      window.addEventListener(type, (event) => this.onKey(event), { capture: true });
    }
  }

  onPress(listener: (tab: SideTab) => void): void {
    this.listener = listener;
  }

  // as in the client, a key moves to the tab just given it
  private freeKey(changed: HTMLSelectElement): void {
    for (const select of this.selects) {
      if (select !== changed && select.value === changed.value) {
        select.value = NO_KEY;
      }
    }
  }

  private onKey(event: KeyboardEvent): void {
    if (!isFunctionKey(event)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "keydown" && !event.repeat) {
      const bound = TAB_KEYS.findIndex((_, i) => this.selects[i]!.value === event.key);
      const tab = TAB_KEYS[bound]?.tab;
      if (tab) {
        this.listener(tab);
      }
    }
  }
}
