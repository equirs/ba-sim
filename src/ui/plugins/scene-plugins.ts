import type { Frame } from "../../render/view";
import type { UseOn } from "../../sim/commands/commands";
import { InteractedTarget, interactHighlights, type InteractFrame } from "./interact-highlight";
import { InteractHighlightPlugin } from "./interact-highlight-plugin";
import { ObjectMarkersPlugin } from "./object-markers-plugin";
import { TileIndicatorsPlugin } from "./tile-indicators-plugin";

/** What the scene plugins add to a frame. */
export type ScenePluginFrame = Pick<Frame, "highlights" | "objectMarkers" | "tileIndicators">;

/** The plugins that draw over the scene: Interact Highlight, Object Markers and Tile Indicators. */
export class ScenePlugins {
  readonly objectMarkers: ObjectMarkersPlugin;
  private readonly highlight: InteractHighlightPlugin;
  private readonly tileIndicators: TileIndicatorsPlugin;
  private readonly interacted = new InteractedTarget();

  constructor(root: HTMLElement, storage: Storage | null) {
    this.objectMarkers = new ObjectMarkersPlugin(root, storage);
    this.highlight = new InteractHighlightPlugin(root);
    this.tileIndicators = new TileIndicatorsPlugin(root);
  }

  /** Applies the frame's clicks and returns what the plugins draw, marked object outlines under Interact Highlight's. */
  frame(interact: InteractFrame, hovered: UseOn | null, now: number): ScenePluginFrame {
    this.interacted.update(interact, now);
    const marked = this.objectMarkers.drawing(interact.game);
    const highlights = interactHighlights(hovered, this.interacted, this.highlight.options(), now);
    return {
      highlights: [...marked.outlines, ...highlights],
      objectMarkers: marked.shapes,
      tileIndicators: this.tileIndicators.options(),
    };
  }
}
