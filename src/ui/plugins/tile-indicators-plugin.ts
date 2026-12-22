import { argbOf, rgbaOf } from "../../markers/marker-color";
import type { TileIndicatorOptions, TileSection, TileStyle } from "../../render/tile-indicators";
import { required } from "../dom";
import { isPluginOn } from "./plugin-switches";

/** The Tile Indicators plugin's settings, read as they stand each frame. */
export class TileIndicatorsPlugin {
  private readonly field: (setting: string) => HTMLInputElement;

  constructor(root: HTMLElement) {
    this.field = (setting) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
  }

  /** Returns the settings, or null while the plugin is off. */
  options(): TileIndicatorOptions | null {
    if (!isPluginOn(this.field("plugin-tile-indicators"))) {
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
    return { highlight: this.field(name).checked, style: readTileStyle(this.field, name) };
  }
}

/** Reads a tile style from the fields named with the prefix, e.g. "path-markers-fill-alpha". */
export function readTileStyle(field: (setting: string) => HTMLInputElement, prefix: string): TileStyle {
  const named = (setting: string) => field(`${prefix}${setting}`);
  const color = (name: string) => rgbaOf(argbOf(named(`${name}-color`).value, named(`${name}-alpha`).valueAsNumber));
  return {
    border: color(""),
    fill: color("-fill"),
    width: Math.max(0, named("-border-width").valueAsNumber || 0),
    corners: named("-corners").checked,
    cornerSize: Math.max(1, named("-corner-size").valueAsNumber || 1),
  };
}
