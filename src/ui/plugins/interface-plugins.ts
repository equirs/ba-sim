import type { FrameRate } from "../../engine/frame-loop";
import type { GuiFrame } from "../../gui/gui-frame";
import { BuffPlugins } from "./buff-plugins";
import { FpsControlPlugin } from "./fps-control-plugin";
import { InventoryGridPlugin } from "./inventory-grid-plugin";
import { InventoryTagsPlugin } from "./inventory-tags-plugin";

/** What the interface plugins add to a frame. */
export type InterfacePluginFrame = Pick<GuiFrame, "inventoryGrid" | "inventoryTags" | "buffs" | "frameRate">;

/** The plugins that draw over the interface and keep their own settings. */
export class InterfacePlugins {
  readonly inventoryTags: InventoryTagsPlugin;
  readonly fpsControl: FpsControlPlugin;
  private readonly inventoryGrid: InventoryGridPlugin;
  private readonly buffs: BuffPlugins;

  constructor(root: HTMLElement, storage: Storage | null) {
    this.inventoryTags = new InventoryTagsPlugin(root, storage);
    this.fpsControl = new FpsControlPlugin(root);
    this.inventoryGrid = new InventoryGridPlugin(root);
    this.buffs = new BuffPlugins(root);
  }

  /** Returns what the plugins draw, given the page's frame rate. */
  frame(rate: FrameRate): InterfacePluginFrame {
    return {
      inventoryGrid: this.inventoryGrid.options(),
      inventoryTags: this.inventoryTags.view(),
      buffs: this.buffs.options(),
      frameRate: this.fpsControl.showsIndicator ? rate : null,
    };
  }
}
