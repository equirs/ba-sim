import { argbOf, rgbaOf } from "../../markers/marker-color";
import type { TileIndicatorOptions, TileSection } from "../../render/tile-indicators";
import { required } from "../dom";

/** The Tile Indicators plugin's settings, read as they stand each frame. */
export class TileIndicatorsPlugin {
  private readonly field: (setting: string) => HTMLInputElement;

  constructor(root: HTMLElement) {
    this.field = (setting) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
  }

  /** Returns the settings, or null while the plugin is off. */
  options(): TileIndicatorOptions | null {
    if (!this.field("plugin-tile-indicators").checked) {
      return null;
    }
    return {
      hovered: this.section("hovered-tile"),
      destination: this.section("destination-tile"),
      trueTile: this.section("true-tile"),
      teammates: this.field("teammate-tiles").checked,
    };
  }

  // a section's settings, named after its highlight checkbox, e.g. "true-tile-fill-alpha"
  private section(name: string): TileSection {
    const field = (setting: string) => this.field(`${name}${setting}`);
    const color = (prefix: string) =>
      rgbaOf(argbOf(field(`${prefix}-color`).value, field(`${prefix}-alpha`).valueAsNumber));
    return {
      highlight: field("").checked,
      style: {
        border: color(""),
        fill: color("-fill"),
        width: Math.max(0, field("-border-width").valueAsNumber || 0),
        corners: field("-corners").checked,
        cornerSize: Math.max(1, field("-corner-size").valueAsNumber || 1),
      },
    };
  }
}
