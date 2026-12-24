import { LOG_GROUPS, LOG_KINDS } from "../../sim/log/wave-log";

const STORAGE_KEY = "ba-sim.log-filters-off";
const POPOVER_ID = "filters";
// each filter's lines, by the data attribute they carry and its values
const FILTERS = { kind: LOG_KINDS, group: LOG_GROUPS };
const TITLES = { kind: "What", group: "Who" };

/** The logs window's filters, in a popover under a button. Those turned off are remembered. */
export class LogFilters {
  /** The button, the popover, and the styles that hide what is off. */
  readonly elements: readonly HTMLElement[];
  private readonly button = document.createElement("button");
  private readonly hiding = document.createElement("style");
  private readonly off: Set<string>;

  /** `onChange` runs after a filter hides or shows lines, which moves the rest. */
  constructor(
    private readonly storage: Storage | null,
    private readonly onChange: () => void,
  ) {
    this.off = new Set(savedFilters(storage));
    const popover = document.createElement("div");
    popover.id = POPOVER_ID;
    popover.popover = "auto";
    popover.append(this.fieldset("kind"), this.fieldset("group"));
    this.button.setAttribute("popovertarget", POPOVER_ID);
    this.elements = [this.button, popover, this.hiding];
    this.apply();
  }

  private fieldset(attribute: keyof typeof FILTERS): HTMLElement {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = TITLES[attribute];
    fieldset.append(legend);
    for (const [value, name] of Object.entries(FILTERS[attribute])) {
      fieldset.append(this.checkbox(`[data-${attribute}="${value}"]`, name));
    }
    return fieldset;
  }

  // a checkbox that shows or hides the lines the selector matches
  private checkbox(selector: string, name: string): HTMLElement {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !this.off.has(selector);
    box.addEventListener("change", () => {
      if (box.checked) {
        this.off.delete(selector);
      } else {
        this.off.add(selector);
      }
      this.apply();
      this.save();
      this.onChange();
    });
    label.append(box, ` ${name}`);
    return label;
  }

  private apply(): void {
    this.button.textContent = this.off.size === 0 ? "Filters" : `Filters (${this.off.size} off)`;
    this.hiding.textContent = this.off.size === 0 ? "" : `${[...this.off].join(", ")} { display: none; }`;
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify([...this.off]));
    } catch {
      // the filters stay as they are for this visit
    }
  }
}

// the saved filters that still exist
function savedFilters(storage: Storage | null): string[] {
  const known = Object.entries(FILTERS).flatMap(([attribute, values]) =>
    Object.keys(values).map((value) => `[data-${attribute}="${value}"]`),
  );
  try {
    const saved: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? known.filter((selector) => saved.includes(selector)) : [];
  } catch {
    return [];
  }
}
