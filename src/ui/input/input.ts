import { cssScale } from "../../render/css-scale";
import type { Point } from "../../render/camera";
import type { UseOn } from "../../sim/commands/commands";
import { menuEntries } from "../menus/context-menu";
import { highlightedTarget } from "../plugins/interact-highlight";
import { addShiftEntries } from "../menus/shift-menu";
import { withCtrl } from "../menus/click-options";
import type { MenuOption } from "../menus/menu-options";
import type { ClientGui } from "../../gui/client-gui";
import type { ViewInputParts } from "./input-parts";
import { PointOptions } from "./point-options";
import { bindTouch } from "./touch-input";

/** A mouse button's press, or the tap that stands in for it. */
export interface Press {
  readonly point: Point;
  readonly button: number;
  readonly shift: boolean;
  /** In milliseconds, on the page's clock. */
  readonly time: number;
}

type MouseHandler = (press: Press, event: PointerEvent) => void;

/**
 * Turns clicks on the views into queued commands, with OSRS left-click and right-click menu behavior. The client's
 * interface takes clicks where it covers the view: its inventory items can be dragged to other slots, and a click on
 * its minimap walks there. Shift makes a left-click on a tile walk, and adds RuneLite's "Mark Tile" option and a
 * "Mark LOS" option to the right-click menu. Ctrl held when a walk or interaction is picked inverts run for that path.
 */
export class ViewInput {
  private pointer: { readonly point: Point; readonly shift: boolean } | null = null;
  /** Finds the options at points of the view. */
  readonly finder: PointOptions;
  // ctrl at the last press, which the page's own menu takes too
  private ctrl = false;
  // the held item's left-click option, as the press found it
  private heldOption: MenuOption | undefined;

  constructor(
    private readonly area: HTMLElement,
    private readonly parts: ViewInputParts,
  ) {
    this.finder = new PointOptions(parts);
    for (const canvas of area.querySelectorAll<HTMLCanvasElement>("canvas:not(.view__gui)")) {
      this.bindMouse(canvas);
      bindTouch(canvas, this, parts);
    }
    // the game menu opens under the pointer on mouse down, so the browser's menu event lands on it rather than the canvas
    area.addEventListener("contextmenu", (event) => event.preventDefault());
    window.addEventListener("pointerdown", (event) => (this.ctrl = event.ctrlKey && parts.display.ctrlClickRun), {
      capture: true,
    });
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
    return this.pointer === null ? [] : this.finder.at(this.pointer.point, this.pointer.shift);
  }

  /**
   * Returns the object or item the hovered menu line acts on, as RuneLite's Interact Highlight plugin picks it: the
   * open menu's line under the pointer, or else its top line.
   */
  hoveredTarget(): UseOn | null {
    const menu = this.parts.gui.menu;
    const line = menu.isOpen && this.point !== null ? (menu.entryAt(this.point) ?? menu.topEntry) : this.options()[0];
    const scenery = this.parts.timeline.game.layout.scenery;
    return line?.command?.type === "interact" ? highlightedTarget(line.command.target, scenery) : null;
  }

  private bindMouse(canvas: HTMLCanvasElement): void {
    const listen = (type: "pointermove" | "pointerleave" | "pointerdown" | "pointerup", act: MouseHandler) =>
      canvas.addEventListener(type, (event) => {
        if (event.pointerType !== "touch") {
          act(this.pressOf(event), event);
        }
      });
    listen("pointermove", ({ point, shift, time }) => {
      const { menu } = this.parts.gui;
      this.pointAt(point, shift);
      this.drag(point, time);
      if (menu.isOpen && !menu.isNear(point)) {
        menu.close();
      }
    });
    listen("pointerleave", () => {
      this.pointAt(null);
      this.parts.gui.menu.close();
    });
    // OSRS acts on mouse down, not on release
    listen("pointerdown", (press, event) => {
      if (this.press(press)) {
        // keeps the release coming here when it lands off the canvas
        canvas.setPointerCapture(event.pointerId);
      }
    });
    listen("pointerup", (press) => this.release(press));
    canvas.addEventListener("wheel", (event) => this.zoom(event), { passive: false });
  }

  private setShift(shift: boolean): void {
    if (this.pointer !== null) {
      this.pointer = { ...this.pointer, shift };
    }
  }

  /** Points at a spot in the view, or at none. */
  pointAt(point: Point | null, shift = false): void {
    this.pointer = point === null ? null : { point, shift };
    this.parts.views.hoveredTile = point === null ? null : this.finder.tileAt(point);
  }

  /** Moves whatever a press holds. */
  drag(point: Point, time: number): void {
    const { gui } = this.parts;
    gui.drag.move(point, time);
    gui.loadout?.move(point);
    gui.chat.scroll.drag(point);
    gui.overlays.arranger.drag(point);
  }

  /** Acts on a press, and returns whether it holds something until its release. */
  press(press: Press): boolean {
    if (this.hold(press)) {
      return true;
    }
    if (!this.pressInterface(press)) {
      this.pressOption(press);
    }
    return false;
  }

  /** Starts holding what a drag from the press moves, and returns whether there is anything. */
  hold(press: Press): boolean {
    const { point, button } = press;
    const { gui } = this.parts;
    // a replayed click's menu ignores the pointer, so any press closes it
    gui.replay.closeMenu();
    // RuneLite's overlays take a press while they're managed, before the client does
    if (gui.overlays.arranger.press(point, button) || this.pressLoadout(press)) {
      return true;
    }
    if (button !== 0 || gui.menu.isOpen) {
      return false;
    }
    return gui.pressChatScrollbar(point, performance.now()) || this.holdItem(press);
  }

  private pressOption({ point, button, shift }: Press): void {
    const options = this.finder.at(point, shift);
    if (button === 0) {
      const top = options[0];
      this.parts.selection.clear();
      if (top !== undefined) {
        this.choose(top);
        if (top.command !== null) {
          this.parts.gui.cross.show(top.command, point, performance.now());
        }
      }
    } else if (button === 2) {
      this.openMenu(point, options, shift);
    }
  }

  // the loadout window takes every press while it's open, where only the left button acts
  private pressLoadout({ point, button }: Press): boolean {
    const { gui } = this.parts;
    if (gui.loadout === null) {
      return false;
    }
    if (button === 0 && !gui.pressTab(point)) {
      gui.loadout.press(point, gui.loadoutView());
    }
    return true;
  }

  // handles a press the client's interface takes itself, and returns whether it did
  private pressInterface({ point, button }: Press): boolean {
    const { gui } = this.parts;
    if (gui.menu.isOpen) {
      this.pickMenuLine(gui, point);
      return true;
    }
    // RuneLite's minimap zoom takes a right click on the map to reset, before the menu opens
    if (button === 2 && gui.resetMinimapZoom(point)) {
      return true;
    }
    if (button !== 0) {
      return false;
    }
    if (gui.pressTab(point)) {
      this.parts.selection.clear();
      return true;
    }
    // a click on the minimap walks there at once, without a menu option
    const mapped = gui.minimapTileAt(point);
    if (mapped === null) {
      return false;
    }
    this.parts.selection.clear();
    this.parts.timeline.push(withCtrl({ type: "walk", target: mapped }, this.ctrl));
    return true;
  }

  // as in the client, any click while its menu is open picks the line under it, or just closes the menu
  private pickMenuLine(gui: ClientGui, point: Point): void {
    const entry = gui.menu.entryAt(point);
    gui.menu.close();
    // the client ends a selection on any line it runs, Cancel included
    if (entry !== null) {
      this.parts.selection.clear();
    }
    entry?.select();
    if (entry?.command !== undefined) {
      gui.cross.show(entry.command, point, performance.now());
    }
  }

  // starts holding the inventory item under the point, whose click waits for the release as in the client
  private holdItem({ point, shift, time }: Press): boolean {
    const { gui } = this.parts;
    const slot = gui.slotAt(point) ?? null;
    if (slot === null || this.parts.timeline.shownInventory[slot] === null) {
      return false;
    }
    gui.drag.press(slot, point, time);
    this.heldOption = this.finder.at(point, shift)[0];
    return true;
  }

  /** Drops or clicks what the left button's press held. */
  release({ point, button, time }: Press): void {
    const { gui } = this.parts;
    if (button !== 0) {
      return;
    }
    if (gui.overlays.arranger.release(point)) {
      return;
    }
    gui.chat.scroll.release();
    if (gui.loadout !== null) {
      gui.loadout.release(point, gui.loadoutView());
      return;
    }
    if (!gui.drag.held) {
      return;
    }
    const result = gui.drag.release(gui.slotAt(point), point, time);
    if (result?.kind === "swap") {
      this.parts.timeline.push({ type: "swap", from: result.from, to: result.to });
    } else if (result?.kind === "click") {
      this.clickHeldItem();
    }
  }

  /**
   * Clicks a held item once the inventory closes (e.g. with a function key), without waiting for the release. One being
   * dragged is let go instead. This runs every frame, since a cast can also change tabs.
   */
  clickHiddenItem(): void {
    const { gui } = this.parts;
    const { drag } = gui;
    if (drag.held === null || gui.openTab() === "inventory") {
      return;
    }
    const dragging = drag.dragged !== null;
    drag.cancel();
    if (!dragging) {
      this.clickHeldItem();
    }
  }

  // clicks the item pressed, wherever the release lands. Any click ends a selection, which the item may then take up
  private clickHeldItem(): void {
    this.parts.selection.clear();
    if (this.heldOption !== undefined) {
      this.choose(this.heldOption);
    }
  }

  // takes an option up: queues its command, and selects or clears the item to use
  private choose(option: MenuOption): void {
    const { selection, timeline } = this.parts;
    selection.choose(option, timeline.shownInventory);
    option.act?.();
    // as in the client, a spell cast on items opens the inventory
    if (option.selectSpell !== undefined) {
      this.parts.gui.showTab("inventory");
    }
    if (option.command !== null) {
      timeline.push(withCtrl(option.command, this.ctrl));
    }
  }

  private openMenu(point: Point, options: readonly MenuOption[], shift: boolean): void {
    const entries = menuEntries(options, (option) => this.choose(option));
    const { gui } = this.parts;
    if (shift) {
      const bounds = this.area.getBoundingClientRect();
      const scale = cssScale(this.area);
      const pagePoint = { x: bounds.left + point.x * scale.x, y: bounds.top + point.y * scale.y };
      addShiftEntries(entries, options, this.parts, {
        tile: this.finder.tileAt(point),
        slot: gui.slotAt(point),
        pagePoint,
      });
    }
    gui.openMenu(entries, point);
  }

  private zoom(event: WheelEvent): void {
    event.preventDefault();
    if (this.parts.gui.scroll(this.pointIn(event), Math.sign(event.deltaY))) {
      return;
    }
    this.parts.views.active.zoom(-Math.sign(event.deltaY));
  }

  /** Returns the press an event stands for, in the view's own pixels. */
  pressOf(event: PointerEvent): Press {
    // not the event's timeStamp, whose clock can drift from the one frames use
    const time = performance.now();
    return { point: this.pointIn(event), button: event.button, shift: event.shiftKey, time };
  }

  // in the view's own pixels, which Stretched Mode scales on the page
  private pointIn(event: MouseEvent): Point {
    const bounds = this.area.getBoundingClientRect();
    const scale = cssScale(this.area);
    return { x: (event.clientX - bounds.left) / scale.x, y: (event.clientY - bounds.top) / scale.y };
  }
}
