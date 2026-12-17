import { bindNumberLimits } from "./number-limits";
import { alphaOf, argbOf, opaqueColor } from "../../markers/marker-color";
import type { Point } from "../../render/camera";

const EDGE_MARGIN = 8;

/** A color input and an opacity field that edit one "#AARRGGBB" color together. */
export class ColorAlphaInputs {
  constructor(
    private readonly color: HTMLInputElement,
    private readonly alpha: HTMLInputElement,
    onInput: (argb: string) => void,
  ) {
    for (const input of [color, alpha]) {
      input.addEventListener("input", () => onInput(this.argb));
    }
  }

  get argb(): string {
    return argbOf(this.color.value, Number(this.alpha.value));
  }

  set argb(argb: string) {
    this.color.value = opaqueColor(argb);
    this.alpha.value = String(alphaOf(argb));
  }
}

/**
 * Opens a color and opacity editor at the page position, which reports each edit until a press outside or Escape.
 * Without `alpha`, the opacity stays as given and the editor shows only the color.
 */
export function openColorPopover(
  argb: string,
  at: Point,
  onInput: (argb: string) => void,
  { alpha: showAlpha = true }: { readonly alpha?: boolean } = {},
): void {
  const color = field("color");
  const alpha = field("number");
  alpha.min = "0";
  alpha.max = "255";
  alpha.step = "1";
  new ColorAlphaInputs(color, alpha, onInput).argb = argb;

  const popover = document.createElement("div");
  popover.className = "color-popover";
  popover.append(row("Color", color), ...(showAlpha ? [row("Opacity", alpha)] : []));
  bindNumberLimits(popover);
  document.body.append(popover);
  popover.style.left = `${Math.max(EDGE_MARGIN, Math.min(at.x, innerWidth - popover.offsetWidth - EDGE_MARGIN))}px`;
  popover.style.top = `${Math.max(EDGE_MARGIN, Math.min(at.y, innerHeight - popover.offsetHeight - EDGE_MARGIN))}px`;

  const pressed = (event: PointerEvent) => {
    if (!popover.contains(event.target as Node)) {
      close();
    }
  };
  const keyed = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      close();
    }
  };
  const close = () => {
    popover.remove();
    document.removeEventListener("pointerdown", pressed, true);
    document.removeEventListener("keydown", keyed);
  };
  // the capture phase of the press that opened the popover has already passed
  document.addEventListener("pointerdown", pressed, true);
  document.addEventListener("keydown", keyed);
}

function field(type: string): HTMLInputElement {
  const input = document.createElement("input");
  input.type = type;
  return input;
}

function row(text: string, input: HTMLInputElement): HTMLLabelElement {
  const name = document.createElement("span");
  name.className = "panel__label";
  name.textContent = text;
  const label = document.createElement("label");
  label.className = "panel__row";
  label.append(name, input);
  return label;
}
