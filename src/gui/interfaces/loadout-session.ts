import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import type { LoadoutPlace } from "../../ui/setup/loadout-editor";
import type { MenuOption } from "../../ui/menus/menu-options";
import { equipmentSlotAt } from "../tabs/equipment-tab";
import type { Size } from "../gui-canvas";
import type { LoadoutButton, LoadoutWindow } from "./loadout-window";
import { inSidePanel, slotAt } from "../tabs/side-panel";
import type { SidePanelLayout, SideTab } from "../tabs/side-panel-layout";

/** Where the interface lies this frame, which places the window's and the tabs' parts. */
export interface LoadoutView {
  readonly view: Size;
  readonly layout: ClientLayout;
  readonly panel: SidePanelLayout;
  readonly tab: SideTab | null;
}

/**
 * The loadout window while it is open, which takes every click on the interface: items drag between its list and the
 * open inventory or equipment tab, and its buttons act.
 */
export class LoadoutSession {
  constructor(
    readonly window: LoadoutWindow,
    private readonly act: (button: LoadoutButton) => void,
  ) {}

  /** Returns the hover option at the point. */
  optionsAt(point: Point, at: LoadoutView): MenuOption[] {
    return this.window.optionsAt(this.partAt(point, at));
  }

  /** Presses the scrollbar or a button, or starts holding the item at the point. */
  press(point: Point, at: LoadoutView): boolean {
    if (this.window.pressScrollbar(at.view, at.layout, point)) {
      return true;
    }
    const part = this.partAt(point, at);
    if (typeof part === "string") {
      this.act(part);
    } else {
      this.window.pressAt(part, point);
    }
    return true;
  }

  move(point: Point): void {
    this.window.movePointer(point);
  }

  /** Drops the held item where the pointer is, or clicks it. */
  release(point: Point, at: LoadoutView): void {
    this.window.release(this.dropAt(point, at));
  }

  /** Lets go of the held item where it was. */
  cancel(): void {
    this.window.release(null);
  }

  // the place a drop on the point moves an item to, where anywhere off the side panel's slots removes it
  private dropAt(point: Point, at: LoadoutView): LoadoutPlace | null {
    const part = this.partAt(point, at);
    if (typeof part !== "string" && part !== null) {
      return part;
    }
    const removes = typeof part === "string" || !inSidePanel(at.panel, point, at.tab !== null);
    return removes ? { kind: "list", item: null } : null;
  }

  // the window's list item or button, or else the inventory or worn slot of the open tab
  private partAt(point: Point, { view, layout, panel, tab }: LoadoutView): LoadoutPlace | LoadoutButton | null {
    const part = this.window.partAt(view, layout, point);
    if (part !== null) {
      return part;
    }
    if (tab === "inventory") {
      const slot = slotAt(panel, point);
      return slot === null ? null : { kind: "inventory", slot };
    }
    const worn = tab === "equipment" ? equipmentSlotAt(panel.content, point) : null;
    return worn === null ? null : { kind: "worn", slot: worn };
  }
}
