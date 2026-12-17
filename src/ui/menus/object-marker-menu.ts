import { argbOf, opaqueColor } from "../../markers/marker-color";
import { isMarkable, type MarkableObject, type ObjectMarkers } from "../../markers/object-markers";
import type { Point } from "../../render/camera";
import { openColorPopover } from "../settings/color-alpha";
import type { MenuEntry } from "./context-menu";
import type { MenuOption, MenuTarget } from "./menu-options";

// RuneLite's Color.RED, GREEN, BLUE, YELLOW and MAGENTA, which fill out the color submenus
const DEFAULT_COLORS = ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff"];
const MAX_COLORS = 5;
const OPAQUE = 255;
// default fills take an opaque color's alpha divided by this
const FILL_ALPHA_DIVISOR = 12;
// where the fill picker starts for a mark with no fill: RuneLite's hull fill
const HULL_FILL = "#32000000";

/** The marks, and the colors new marks take. */
export interface ObjectMarking {
  readonly marks: ObjectMarkers;
  readonly region: number;
  /** Returns the colors a new mark takes, in "#AARRGGBB". */
  newColors(): { readonly borderColor: string; readonly fillColor: string | null };
}

/**
 * Puts RuneLite's "Mark object" line above each object's Examine, as Object Markers does on a shift right-click. A
 * marked object also gets border color, fill color and style submenus. Color editors open at the page point.
 */
export function addObjectMarkers(
  entries: MenuEntry[],
  options: readonly MenuOption[],
  marking: ObjectMarking,
  editorAt: Point,
): void {
  for (let i = options.length - 1; i >= 0; i--) {
    const { action, examined, target } = options[i]!;
    if (action === "Examine" && examined !== undefined && isMarkable(examined) && target !== null) {
      entries.splice(i, 0, ...objectMarkerEntries(marking, examined, target, editorAt));
    }
  }
}

/** Returns the Mark or Unmark line for the object, then the submenus of a marked one. */
export function objectMarkerEntries(
  marking: ObjectMarking,
  object: MarkableObject,
  target: MenuTarget,
  editorAt: Point,
): MenuEntry[] {
  const { marks, region } = marking;
  const mark = marks.markOf(region, object);
  const toggle = () => marks.toggle(region, object, target.name, marking.newColors());
  const markLine = { action: mark ? "Unmark object" : "Mark object", target, select: toggle };
  if (mark === undefined) {
    return [markLine];
  }
  const setBorder = (color: string) => marks.update(region, object, { borderColor: color });
  const setFill = (color: string | null) => marks.update(region, object, { fillColor: color });
  const pick = (start: string, set: (color: string) => void) => () => openColorPopover(start, editorAt, set);
  const borderStart = mark.borderColor ?? marking.newColors().borderColor;
  const fills = DEFAULT_COLORS.map((color) => argbOf(color, Math.floor(OPAQUE / FILL_ALPHA_DIVISOR)));
  const subLine = (action: string, select: () => void): MenuEntry => ({ action, target: null, select });
  return [
    markLine,
    submenuLine("Mark border color", target, [
      ...colorLines(
        marks.usedColors(region, "borderColor"),
        DEFAULT_COLORS.map((c) => argbOf(c, OPAQUE)),
        setBorder,
      ),
      subLine("Pick color", pick(borderStart, setBorder)),
    ]),
    submenuLine("Mark fill color", target, [
      ...colorLines(marks.usedColors(region, "fillColor"), fills, setFill),
      subLine("Pick color", pick(mark.fillColor ?? HULL_FILL, setFill)),
      subLine("Reset", () => setFill(null)),
    ]),
    submenuLine("Mark style", target, [
      subLine("Hull", () => marks.toggleStyle(region, object, "hull")),
      subLine("Outline", () => marks.toggleStyle(region, object, "outline")),
      subLine("Clickbox", () => marks.toggleStyle(region, object, "clickbox")),
      subLine("Tile", () => marks.toggleStyle(region, object, "tile")),
      subLine("Reset", () => marks.update(region, object, { styles: [] })),
    ]),
  ];
}

function submenuLine(action: string, target: MenuTarget, submenu: MenuEntry[]): MenuEntry {
  return { action, target, select: () => {}, submenu };
}

// the colors marks use, topped up to five with the defaults, each in its own color without its alpha
function colorLines(used: readonly string[], defaults: readonly string[], set: (color: string) => void): MenuEntry[] {
  const colors = [...used];
  for (const color of defaults) {
    if (colors.length < MAX_COLORS && !colors.includes(color)) {
      colors.push(color);
    }
  }
  return colors.map((color) => ({
    action: "Set color",
    actionColor: opaqueColor(color).toLowerCase(),
    target: null,
    select: () => set(color),
  }));
}
