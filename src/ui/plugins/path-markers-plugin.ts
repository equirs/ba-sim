import type { TileStyle } from "../../render/tile-indicators";
import { required } from "../dom";
import { readTileStyle } from "./tile-indicators-plugin";

/** The Path Markers plugin's tile style, read as it stands each frame. */
export class PathMarkersPlugin {
  private readonly field: (setting: string) => HTMLInputElement;

  constructor(root: HTMLElement) {
    this.field = (setting) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
  }

  /** Returns the style of the tiles the player will stand on, or null while the plugin is off. */
  style(): TileStyle | null {
    return this.field("plugin-path-markers").checked ? readTileStyle(this.field, "path-markers") : null;
  }
}
