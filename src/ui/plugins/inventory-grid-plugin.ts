import { clampAlpha } from "../../markers/marker-color";
import type { InventoryGridOptions } from "../../gui/overlays/inventory-grid";
import type { Rgba } from "../../render/view";
import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

/** The Inventory Grid plugin's settings, read as they stand each frame. */
export class InventoryGridPlugin {
  private readonly enabled: HTMLInputElement;
  private readonly showItem: HTMLInputElement;
  private readonly showGrid: HTMLInputElement;
  private readonly showHighlight: HTMLInputElement;
  private readonly gridColor: () => Rgba;
  private readonly highlightColor: () => Rgba;

  constructor(root: HTMLElement) {
    const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
    this.enabled = field("plugin-inventory-grid");
    this.showItem = field("inventory-grid-show-item");
    this.showGrid = field("inventory-grid-show-grid");
    this.showHighlight = field("inventory-grid-highlight");
    this.gridColor = colorReader(field("inventory-grid-color"), field("inventory-grid-opacity"));
    this.highlightColor = colorReader(
      field("inventory-grid-highlight-color"),
      field("inventory-grid-highlight-opacity"),
    );
  }

  /** Returns the settings, or null when the plugin is off. */
  options(): InventoryGridOptions | null {
    return isPluginOn(this.enabled)
      ? {
          showItem: this.showItem.checked,
          showGrid: this.showGrid.checked,
          showHighlight: this.showHighlight.checked,
          gridColor: this.gridColor(),
          highlightColor: this.highlightColor(),
        }
      : null;
  }
}

// a color picker's "#rrggbb" with an opacity field's 0 to 255, as the page's pickers have no alpha
function colorReader(color: HTMLInputElement, opacity: HTMLInputElement): () => Rgba {
  return () => {
    const channel = (start: number) => Number.parseInt(color.value.slice(start, start + 2), 16);
    return { r: channel(1), g: channel(3), b: channel(5), a: clampAlpha(opacity.valueAsNumber) };
  };
}
