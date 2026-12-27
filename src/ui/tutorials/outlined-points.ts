import type { LoadoutView } from "../../gui/interfaces/loadout-session";
import type { Minimap, MinimapPlace } from "../../gui/minimap/minimap";
import { slotBounds } from "../../gui/tabs/side-panel";
import type { Point } from "../../render/camera";
import type { RenderRangeOptions } from "../../render/canvas/render-fade";
import { targetCenter } from "../../render/motion/target-center";
import type { Frame, GameView } from "../../render/view";
import type { ItemKind } from "../../sim/items/items";
import type { ShownPoint } from "../../scripting/run/tutorial-log";
import type { OutlinedPoint } from "./label-places";

/** What the outlines are found from. */
export interface OutlineSources {
  readonly view: GameView;
  readonly frame: Pick<Frame, "game" | "player" | "progress">;
  readonly gui: LoadoutView;
  readonly slots: readonly (ItemKind | null)[];
  readonly minimap: Minimap;
  /** How the view shows actors beyond the render distance. */
  readonly range: RenderRangeOptions;
}

/** A point's place on the minimap. */
export interface MinimapMark extends MinimapPlace {
  /** CSS hex. */
  readonly color: string;
}

/** Returns the minimap places of a tutorial's points that aren't inventory items. */
export function minimapMarks(points: readonly ShownPoint[], sources: OutlineSources): MinimapMark[] {
  return points.flatMap(({ at, color }) => {
    const center = at.kind === "item" ? null : targetCenter(at, sources.frame, sources.range);
    const place = center === null ? null : sources.minimap.placeOf(sources.gui.view, center);
    return place === null ? [] : [{ ...place, color }];
  });
}

/** Returns the outlines of a tutorial's points that show. An item has one per slot, the first with the label. */
export function outlinedPoints(points: readonly ShownPoint[], sources: OutlineSources): OutlinedPoint[] {
  return points.flatMap(({ at, label, color }) => {
    if (at.kind === "item") {
      return itemOutlines(at.item, sources).map((polygon, i) => ({ polygon, label: i === 0 ? label : "", color }));
    }
    const polygon = sources.view.targetOutline(at, sources.frame);
    return polygon === null ? [] : [{ polygon, label, color }];
  });
}

function itemOutlines(item: ItemKind, { gui, slots }: OutlineSources): Point[][] {
  if (gui.tab !== "inventory") {
    return [];
  }
  return slots.flatMap((held, slot) => {
    if (held !== item) {
      return [];
    }
    const { x, y, width, height } = slotBounds(gui.panel, slot);
    return [
      [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ],
    ];
  });
}
