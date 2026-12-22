import { markedDrawing, type MarkedDrawing, type ObjectMarkerSettings } from "../../markers/marked-shapes";
import { argbOf } from "../../markers/marker-color";
import { MARK_STYLES, ObjectMarkers } from "../../markers/object-markers";
import type { Game } from "../../sim/game";
import { required } from "../dom";
import type { ObjectMarking } from "../menus/object-marker-menu";
import { isPluginOn } from "./plugin-switches";

const NOTHING: MarkedDrawing = { shapes: [], outlines: [] };

/** The Object Markers plugin's settings, read as they stand each frame, and its marks. */
export class ObjectMarkersPlugin {
  readonly marks: ObjectMarkers;
  private readonly field: (setting: string) => HTMLInputElement;
  private readonly feather: HTMLSelectElement;

  constructor(root: HTMLElement, storage: Storage | null) {
    this.marks = new ObjectMarkers(storage);
    this.field = (setting) => required<HTMLInputElement>(root, `[data-setting=${setting}]`);
    this.feather = required<HTMLSelectElement>(root, "[data-setting=object-markers-feather]");
  }

  get on(): boolean {
    return isPluginOn(this.field("plugin-object-markers"));
  }

  settings(): ObjectMarkerSettings {
    const { field } = this;
    const color = (name: string) => argbOf(field(`${name}-color`).value, field(`${name}-alpha`).valueAsNumber);
    return {
      styles: MARK_STYLES.filter((style) => field(`object-markers-${style}`).checked),
      markerColor: color("object-markers"),
      fillColor: field("object-markers-fill").checked ? color("object-markers-fill") : null,
      borderWidth: Math.max(0, field("object-markers-border-width").valueAsNumber || 0),
      outlineFeather: Number(this.feather.value),
    };
  }

  /** Returns the marks in the region, and the colors new ones take. */
  marking(region: number): ObjectMarking {
    return {
      marks: this.marks,
      region,
      newColors: () => {
        const { markerColor, fillColor } = this.settings();
        return { borderColor: markerColor, fillColor };
      },
    };
  }

  /** Returns what the marks in the game's region draw, or nothing while the plugin is off. */
  drawing(game: Game): MarkedDrawing {
    return this.on ? markedDrawing(this.marks.marksIn(game.region), this.settings(), game) : NOTHING;
  }
}
