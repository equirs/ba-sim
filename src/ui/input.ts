import type { ClientGui } from "../gui/client-gui";
import type { LosMarker } from "../markers/los-marker";
import type { TileMarkers } from "../markers/tile-markers";
import type { Point } from "../render/camera";
import type { ClickTarget, DisplayOptions } from "../render/view";
import type { ViewSwitch } from "../render/view-switch";
import type { Timeline } from "../timeline";
import type { Target } from "../sim/commands";
import type { Role } from "../sim/game";
import { isPoisonFood, type PoisonFood } from "../sim/items";
import { SEAT_ROLES } from "../sim/scroll-order";
import type { Tile } from "../sim/tile";
import { ContextMenu, type MenuEntry } from "./context-menu";
import { losEntry, markerEntries } from "./marker-menu";
import { menuOptions, type MenuOption } from "./menu-options";

const ZOOM_STEP = 1.1;

export interface ViewInputParts {
  readonly views: ViewSwitch;
  readonly timeline: Timeline;
  readonly markers: TileMarkers;
  readonly los: LosMarker;
  readonly display: Pick<DisplayOptions, "showGroundMarkers" | "showMarkedLos">;
  /** The client's interface, once loaded. */
  readonly gui: () => ClientGui | null;
}

/**
 * Turns clicks on the views into queued commands, with OSRS left-click and right-click menu behavior. The client's
 * interface takes clicks where it covers the view: its inventory items can be dragged to other slots, and a click on
 * its minimap walks there. Shift makes a left-click on a tile walk, and adds RuneLite's "Mark tile" option and a
 * "Mark LOS" option to the right-click menu.
 */
export class ViewInput {
  private readonly menu: ContextMenu;
  private pointer: { readonly point: Point; readonly shift: boolean } | null = null;
  // the inventory food chosen with Use, which the next click uses or cancels
  private selected: { readonly slot: number; readonly food: PoisonFood } | null = null;

  constructor(
    private readonly area: HTMLElement,
    private readonly parts: ViewInputParts,
  ) {
    this.menu = new ContextMenu(area);

    for (const canvas of area.querySelectorAll<HTMLCanvasElement>("canvas:not(.view__gui)")) {
      canvas.addEventListener("pointermove", (event) => this.move(event));
      canvas.addEventListener("pointerleave", () => this.leave());
      // OSRS acts on mouse down, not on release
      canvas.addEventListener("pointerdown", (event) => this.press(event));
      canvas.addEventListener("pointerup", (event) => this.release(event));
      canvas.addEventListener("wheel", (event) => this.zoom(event), { passive: false });
    }
    // the game menu opens under the pointer on mouse down, so the browser's menu event lands on it rather than the canvas
    area.addEventListener("contextmenu", (event) => event.preventDefault());
    // shift changes the left-click option without the pointer moving
    for (const type of ["keydown", "keyup"] as const) {
      window.addEventListener(type, (event) => {
        if (event.key === "Shift") {
          this.setShift(event.shiftKey);
        }
      });
    }
    // keys released while another window has focus never send a keyup
    window.addEventListener("blur", () => this.setShift(false));
  }

  /** The pointer in the view's pixels, or null when it is outside the view. */
  get point(): Point | null {
    return this.pointer?.point ?? null;
  }

  /** Returns the options under the pointer, the left-click one first. */
  options(): MenuOption[] {
    return this.pointer === null ? [] : this.optionsAt(this.pointer.point, this.pointer.shift);
  }

  /**
   * Returns the object or item the hovered menu line acts on, as RuneLite's Interact Highlight plugin picks it: the
   * open menu's line under the pointer, or else its top line.
   */
  hoveredTarget(): Target | null {
    const menu = this.parts.gui()?.menu;
    const line = menu?.isOpen && this.point !== null ? (menu.entryAt(this.point) ?? menu.topEntry) : this.options()[0];
    return line?.command?.type === "interact" ? line.command.target : null;
  }

  private move(event: PointerEvent): void {
    const point = this.pointIn(event);
    this.pointer = { point, shift: event.shiftKey };
    this.parts.views.hoveredTile = this.tileAt(point);
    const gui = this.parts.gui();
    gui?.drag.move(point, event.timeStamp);
    if (gui?.menu.isOpen && !gui.menu.isNear(point)) {
      gui.menu.close();
    }
  }

  private setShift(shift: boolean): void {
    if (this.pointer !== null) {
      this.pointer = { ...this.pointer, shift };
    }
  }

  private leave(): void {
    this.pointer = null;
    this.parts.views.hoveredTile = null;
    this.parts.gui()?.menu.close();
  }

  private press(event: PointerEvent): void {
    const point = this.pointIn(event);
    if (this.pressInterface(event, point)) {
      return;
    }
    const options = this.optionsAt(point, event.shiftKey);
    if (event.button === 0) {
      this.menu.close();
      const top = this.selected === null ? options[0] : options.find(({ command }) => command.type === "interact");
      this.select(null);
      if (top !== undefined) {
        this.parts.timeline.push(top.command);
        this.parts.gui()?.cross.show(top.command, point, performance.now());
      }
    } else if (event.button === 2) {
      this.openMenu(point, options, event.shiftKey);
    }
  }

  // handles a press the client's interface takes itself, and returns whether it did
  private pressInterface(event: PointerEvent, point: Point): boolean {
    const gui = this.parts.gui();
    if (gui === null) {
      return false;
    }
    // as in the client, any click while its menu is open picks the line under it, or just closes the menu
    if (gui.menu.isOpen) {
      const entry = gui.menu.entryAt(point);
      gui.menu.close();
      entry?.select();
      if (entry?.command !== undefined) {
        gui.cross.show(entry.command, point, performance.now());
      }
      return true;
    }
    if (event.button !== 0) {
      return false;
    }
    if (gui.pressTab(point)) {
      return true;
    }
    // a click on the minimap walks there at once, without a menu option
    const mapped = gui.minimapTileAt(point);
    if (mapped !== null) {
      this.parts.timeline.push({ type: "walk", target: mapped });
      return true;
    }
    return this.holdItem(event, point);
  }

  // starts holding the inventory item under the point, whose click waits for the release as in the client
  private holdItem(event: PointerEvent, point: Point): boolean {
    const gui = this.parts.gui();
    const slot = gui?.slotAt(point) ?? null;
    if (gui === null || slot === null || this.parts.timeline.shownInventory[slot] === null) {
      return false;
    }
    gui.drag.press(slot, point, event.timeStamp);
    // keeps the release coming here when it lands off the canvas
    (event.target as Element).setPointerCapture(event.pointerId);
    return true;
  }

  private release(event: PointerEvent): void {
    const gui = this.parts.gui();
    if (event.button !== 0 || !gui?.drag.held) {
      return;
    }
    const point = this.pointIn(event);
    const slot = gui.slotAt(point);
    const result = gui.drag.release(slot, point, event.timeStamp);
    if (result?.kind === "swap") {
      this.parts.timeline.push({ type: "swap", from: result.from, to: result.to });
    } else if (result?.kind === "click") {
      this.clickItem(point, slot, event.shiftKey);
    }
  }

  // a healer's food is selected to use, and any other item takes its top option
  private clickItem(point: Point, slot: number | null, shift: boolean): void {
    if (!shift && this.selectFood(slot)) {
      return;
    }
    const top = this.optionsAt(point, shift)[0];
    if (top !== undefined) {
      this.parts.timeline.push(top.command);
    }
  }

  // the client's menu once the interface has loaded, else the page's own
  private openMenu(point: Point, options: readonly MenuOption[], shift: boolean): void {
    const entries: MenuEntry[] = options.map((option) => ({
      ...option,
      select: () => {
        this.select(null);
        this.parts.timeline.push(option.command);
      },
    }));
    const t = this.tileAt(point);
    if (shift && t !== null) {
      entries.push(...this.markingEntries(t));
    }
    const gui = this.parts.gui();
    if (gui === null) {
      this.menu.open(entries, point.x, point.y);
    } else {
      gui.openMenu(entries, point);
    }
  }

  private markingEntries(t: Tile): MenuEntry[] {
    const { display, markers, los, timeline } = this.parts;
    const { region } = timeline.game;
    return [
      ...(display.showGroundMarkers ? markerEntries(markers, region, t) : []),
      ...(display.showMarkedLos ? [losEntry(los, region, t)] : []),
    ];
  }

  private zoom(event: WheelEvent): void {
    event.preventDefault();
    if (this.parts.gui()?.scroll(this.pointIn(event), Math.sign(event.deltaY))) {
      return;
    }
    this.parts.views.active.zoom(event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
  }

  private optionsAt(point: Point, shift: boolean): MenuOption[] {
    const { timeline, gui } = this.parts;
    const covering = gui();
    if (covering?.covers(point)) {
      return covering.optionsAt(timeline.shownInventory, point, shift, timeline.seat);
    }
    const targets = this.parts.views.active.targetsAt(point, timeline.game);
    const options = menuOptions(
      timeline.game,
      targets.filter((target) => roleCanClick(SEAT_ROLES[timeline.seat], target)),
      // the client offers no walk while an item is selected, and a click off a target cancels it
      this.selected === null ? this.tileAt(point) : null,
      this.selected?.food ?? null,
    );
    return shift ? shiftWalk(options) : options;
  }

  // selects a healer's poisoned food in the slot, as the client's Use option does, and returns whether it did
  private selectFood(slot: number | null): boolean {
    const { timeline } = this.parts;
    const item = slot === null ? null : (timeline.shownInventory[slot] ?? null);
    if (slot === null || SEAT_ROLES[timeline.seat] !== "healer" || item === null || !isPoisonFood(item)) {
      return false;
    }
    this.select(this.selected?.slot === slot ? null : { slot, food: item });
    return true;
  }

  private select(selected: { readonly slot: number; readonly food: PoisonFood } | null): void {
    this.selected = selected;
    const gui = this.parts.gui();
    if (gui !== null) {
      gui.selectedSlot = selected?.slot ?? null;
    }
  }

  // the tile under the point, unless the client's interface covers it
  private tileAt(point: Point): Tile | null {
    const { views, gui } = this.parts;
    return gui()?.covers(point) ? null : views.active.tileAt(point);
  }

  private pointIn(event: MouseEvent): Point {
    const bounds = this.area.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
}

// shift-click walks instead of taking an item or using an object, like a common menu swap
function shiftWalk(options: readonly MenuOption[]): MenuOption[] {
  const walk = options.find((option) => option.command.type === "walk");
  return walk === undefined ? [...options] : [walk, ...options.filter((option) => option !== walk)];
}

// only the defender stocks from their dispenser and fixes traps, and only healers use poisoned food
function roleCanClick(role: Role, target: ClickTarget): boolean {
  switch (target.kind) {
    case "ground-items":
      return true;
    case "dispenser":
    case "trap":
      return role === "defender";
    case "healer-dispenser":
    case "healer":
      return role === "healer";
  }
}
