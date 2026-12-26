import { required } from "../dom";

/** The share of the free space to the left of the client and above it: 0, 0.5 or 1. */
export interface ClientPosition {
  readonly x: number;
  readonly y: number;
}

const SHARES: Readonly<Record<string, number>> = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 };

/** Parses a position setting (e.g. "top right"). Unknown words count as top or left. */
export function parseClientPosition(text: string): ClientPosition {
  const [y = 0, x = 0] = text.split(" ").map((word) => SHARES[word] ?? 0);
  return { x, y };
}

/** Returns the CSS margins that place the client in a flex container, which ignores them while it scrolls. */
export function positionMargins({ x, y }: ClientPosition): string {
  return [y > 0, x < 1, y < 1, x > 0].map((free) => (free ? "auto" : "0")).join(" ");
}

/** Binds the grid of position buttons. Returns a reader of the position, and calls back on each change. */
export function bindClientPosition(root: HTMLElement, onChange: () => void): () => ClientPosition {
  const field = required<HTMLInputElement>(root, "[data-setting=client-position]");
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-position]")];
  const show = () => {
    for (const button of buttons) {
      button.ariaPressed = String(button.dataset.position === field.value);
    }
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      field.value = button.dataset.position!;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  field.addEventListener("change", () => {
    show();
    onChange();
  });
  show();
  return () => parseClientPosition(field.value);
}
