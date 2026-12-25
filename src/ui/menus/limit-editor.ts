import type { Point } from "../../render/camera";
import { openPopover } from "../popover";

/** What a marker can be limited to, e.g. waves. */
export interface LimitChoices<T> {
  /** Explains what an empty choice does, e.g. "With none checked, it shows on every wave." */
  readonly note: string;
  readonly values: readonly T[];
  readonly nameOf: (value: T) => string;
  readonly columns: number;
}

/**
 * Opens a checkbox for each value at the page position, and reports the checked ones after each change, or undefined
 * when none or all are.
 */
export function openLimitEditor<T>(
  { note, values, nameOf, columns }: LimitChoices<T>,
  limit: readonly T[] | undefined,
  at: Point,
  onChange: (limit: readonly T[] | undefined) => void,
): void {
  const boxes = values.map((value) => {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = limit?.includes(value) ?? false;
    return { value, input };
  });
  const grid = document.createElement("div");
  grid.className = "limit-editor";
  grid.style.gridTemplateColumns = `repeat(${columns}, auto)`;
  grid.append(...boxes.map(({ value, input }) => checkbox(input, nameOf(value))));
  grid.addEventListener("change", () => {
    const checked = boxes.filter(({ input }) => input.checked).map(({ value }) => value);
    onChange(checked.length === 0 || checked.length === values.length ? undefined : checked);
  });
  const hint = document.createElement("span");
  hint.className = "panel__note";
  hint.textContent = note;
  openPopover([grid, hint], at);
}

function checkbox(input: HTMLInputElement, name: string): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "panel__check";
  label.append(input, name);
  return label;
}
