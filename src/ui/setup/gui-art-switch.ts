import type { SwitchedAssets } from "../../gui/switched-assets";
import type { ViewSwitch } from "../../render/view-switch";
import type { DisplayOptions } from "../../render/view";

/**
 * Picks the interface's art: Jagex's once it loads, always in the 3D view and in the 2D view with its setting on, and
 * the plain stand-ins otherwise. The setting shows only in the 2D view, and only once Jagex's art has loaded.
 */
export class GuiArtSwitch {
  constructor(
    private readonly art: SwitchedAssets,
    private readonly parts: {
      readonly views: ViewSwitch;
      readonly display: DisplayOptions;
      readonly setting: HTMLElement;
    },
  ) {}

  sync(): void {
    const { views, display, setting } = this.parts;
    this.art.useJagex = views.threeDShown || display.flatClientGui;
    setting.hidden = !this.art.hasJagex || views.threeDShown;
  }
}
