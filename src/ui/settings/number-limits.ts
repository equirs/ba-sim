/**
 * Snaps a typed number back within its field's min and max when the field changes. It listens in the capture phase,
 * so it runs before the listeners that read or save the field.
 */
export function bindNumberLimits(root: HTMLElement): void {
  root.addEventListener(
    "change",
    ({ target }) => {
      if (!(target instanceof HTMLInputElement) || target.type !== "number" || target.value === "") {
        return;
      }
      const min = target.min === "" ? -Infinity : Number(target.min);
      const max = target.max === "" ? Infinity : Number(target.max);
      const clamped = Math.min(max, Math.max(min, target.valueAsNumber));
      if (clamped !== target.valueAsNumber) {
        target.value = String(clamped);
      }
    },
    { capture: true },
  );
}
