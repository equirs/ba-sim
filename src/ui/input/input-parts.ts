import type { ClientGui } from "../../gui/client-gui";
import type { LosMarker } from "../../markers/los-marker";
import type { InventoryTagsPlugin } from "../plugins/inventory-tags-plugin";
import type { ObjectMarkersPlugin } from "../plugins/object-markers-plugin";
import type { MarkerScope, TileMarkers } from "../../markers/tile-markers";
import type { HealerInfoOptions } from "../../render/healer-info";
import type { DisplayOptions } from "../../render/view";
import type { ViewSwitch } from "../../render/view-switch";
import type { Timeline } from "../../timeline";
import type { ItemSelection } from "./item-selection";

/** What the views' input reads and changes. */
export interface ViewInputParts {
  readonly views: ViewSwitch;
  readonly timeline: Timeline;
  readonly markers: TileMarkers;
  readonly markerScope: () => MarkerScope;
  readonly los: LosMarker;
  readonly display: HealerInfoOptions &
    Pick<
      DisplayOptions,
      | "showGroundMarkers"
      | "showMarkedLos"
      | "ctrlClickRun"
      | "highlightCalledFood"
      | "highlightCallOption"
      | "highlightAttackStyle"
      | "npcAttackOptions"
      | "collapseGroundItems"
      | "highlightCalledEgg"
      | "showHealerMenuInfo"
      | "callAlwaysVisible"
    >;
  readonly selection: ItemSelection;
  readonly inventoryTags: InventoryTagsPlugin;
  readonly objectMarkers: ObjectMarkersPlugin;
  /** The client's interface, once loaded. */
  readonly gui: ClientGui;
}
