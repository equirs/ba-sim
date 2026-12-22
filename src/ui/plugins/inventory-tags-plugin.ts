import type { InventoryTagsView } from "../../gui/overlays/inventory-tags";
import { required } from "../dom";
import { InventoryTags } from "./inventory-tags";
import { isPluginOn } from "./plugin-switches";

/** The Inventory Tags plugin's settings, read as they stand each frame, and its tags. */
export class InventoryTagsPlugin {
  readonly tags: InventoryTags;
  private readonly enabled: HTMLInputElement;
  private readonly outline: HTMLInputElement;
  private readonly underline: HTMLInputElement;
  private readonly fill: HTMLInputElement;
  private readonly fillOpacity: HTMLInputElement;

  constructor(root: HTMLElement, storage: Storage | null) {
    this.tags = new InventoryTags(storage);
    const field = (setting: string) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
    this.enabled = field("plugin-inventory-tags");
    this.outline = field("inventory-tags-outline");
    this.underline = field("inventory-tags-underline");
    this.fill = field("inventory-tags-fill");
    this.fillOpacity = field("inventory-tags-fill-opacity");
  }

  get on(): boolean {
    return isPluginOn(this.enabled);
  }

  /** Returns the settings and tags to draw, or null when the plugin is off. */
  view(): InventoryTagsView | null {
    return this.on
      ? {
          outline: this.outline.checked,
          underline: this.underline.checked,
          fill: this.fill.checked,
          fillOpacity: this.fillOpacity.valueAsNumber,
          colorOf: (item) => this.tags.colorOf(item),
        }
      : null;
  }
}
