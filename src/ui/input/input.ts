import { heardItem } from "../../sim/wave/horn-calls";
import type { Point } from "../../render/camera";
import type { UseOn } from "../../sim/commands/commands";
import { isNpcSpell, type SelectedSpell } from "../../sim/commands/spells";
import type { ItemKind } from "../../sim/items/items";
import { SEAT_ROLES } from "../../sim/player/scroll-order";
import type { Tile } from "../../sim/tile";
import { ContextMenu, menuEntries } from "../menus/context-menu";
import { highlightedTarget } from "../plugins/interact-highlight";
import { markingEntries } from "../menus/marker-menu";
import { attackOptionFor, roleOperates, shiftWalk, withCtrl } from "../menus/click-options";
import { menuOptions, npcSpellOptions, type MenuOption } from "../menus/menu-options";
import type { ClientGui } from "../../gui/client-gui";
import type { Used } from "../../gui/replay/replay-steps";
import type { ViewInputParts } from "./input-parts";

// the item or spell chosen to use, which limits the options to its uses
interface Chosen {
  readonly slot: number | null;
  readonly item: ItemKind | null;
  readonly spell: SelectedSpell | null;
}

/**
 * Turns clicks on the views into queued commands, with OSRS left-click and right-click menu behavior. The client's
 * interface takes clicks where it covers the view: its inventory items can be dragged to other slots, and a click on
 * its minimap walks there. Shift makes a left-click on a tile walk, and adds RuneLite's "Mark Tile" option and a
 * "Mark LOS" option to the right-click menu. Ctrl held when a walk or interaction is picked inverts run for that path.
 */
export class ViewInput {
  private readonly menu: ContextMenu;
  private pointer: { readonly point: Point; readonly shift: boolean } | null = null;
  // ctrl at the last press, which the page's own menu takes too
  private ctrl = false;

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
    return this.pointer === null ? [] : this.optionsAt(this.pointer.point, this.pointer.shift);
  }

  /**
   * Returns the object or item the hovered menu line acts on, as RuneLite's Interact Highlight plugin picks it: the
   * open menu's line under the pointer, or else its top line.
   */
  hoveredTarget(): UseOn | null {
    const menu = this.parts.gui()?.menu;
    const line = menu?.isOpen && this.point !== null ? (menu.entryAt(this.point) ?? menu.topEntry) : this.options()[0];
    const scenery = this.parts.timeline.game.layout.scenery;
    return line?.command?.type === "interact" ? highlightedTarget(line.command.target, scenery) : null;
  }

  private move(event: PointerEvent): void {
    const point = this.pointIn(event);
    this.pointer = { point, shift: event.shiftKey };
    this.parts.views.hoveredTile = this.tileAt(point);
    const gui = this.parts.gui();
    gui?.drag.move(point, event.timeStamp);
    gui?.loadout?.move(point);
    gui?.chat.scroll.drag(point);
    gui?.overlays.arranger.drag(point);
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
    const gui = this.parts.gui();
    // a replayed click's menu ignores the pointer, so any press closes it
    gui?.replay.closeMenu();
    // RuneLite's overlays take a press while they're managed, before the client does
    if (gui?.overlays.arranger.press(point, event.button)) {
      (event.target as Element).setPointerCapture(event.pointerId);
      return;
    }
    if (this.pressLoadout(event, point) || this.pressInterface(event, point)) {
      return;
    }
    const options = this.optionsAt(point, event.shiftKey);
    if (event.button === 0) {
      this.menu.close();
      const top = options[0];
      this.parts.selection.clear();
      if (top !== undefined) {
        this.choose(top);
        if (top.command !== null) {
          this.parts.gui()?.cross.show(top.command, point, performance.now());
        }
      }
    } else if (event.button === 2) {
      this.openMenu(point, options, event.shiftKey);
    }
  }

  // the loadout window takes every press while it's open, where only the left button acts
  private pressLoadout(event: PointerEvent, point: Point): boolean {
    const gui = this.parts.gui();
    if (!gui?.loadout) {
      return false;
    }
    if (event.button === 0 && !gui.pressTab(point)) {
      gui.loadout.press(point, gui.loadoutView());
    }
    return true;
  }

  // handles a press the client's interface takes itself, and returns whether it did
  private pressInterface(event: PointerEvent, point: Point): boolean {
    const gui = this.parts.gui();
    if (gui === null) {
      return false;
    }
    if (gui.menu.isOpen) {
      this.pickMenuLine(gui, point);
      return true;
    }
    // RuneLite's minimap zoom takes a right click on the map to reset, before the menu opens
    if (event.button === 2 && gui.resetMinimapZoom(point)) {
      return true;
    }
    if (event.button !== 0) {
      return false;
    }
    if (gui.pressChatScrollbar(point, performance.now())) {
      // keeps a thumb dragged off the canvas moving
      (event.target as Element).setPointerCapture(event.pointerId);
      return true;
    }
    if (gui.pressTab(point)) {
      this.parts.selection.clear();
      return true;
    }
    // a click on the minimap walks there at once, without a menu option
    const mapped = gui.minimapTileAt(point);
    if (mapped !== null) {
      this.parts.selection.clear();
      this.parts.timeline.push(withCtrl({ type: "walk", target: mapped }, this.ctrl));
      return true;
    }
    return this.holdItem(event, point);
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
    if (event.button !== 0 || gui === null) {
      return;
    }
    const point = this.pointIn(event);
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
    const result = gui.drag.release(gui.slotAt(point), point, event.timeStamp);
    if (result?.kind === "swap") {
      this.parts.timeline.push({ type: "swap", from: result.from, to: result.to });
    } else if (result?.kind === "click") {
      this.clickItem(point, event.shiftKey);
    }
  }

  // any click ends a selection, which the item clicked may then take up
  private clickItem(point: Point, shift: boolean): void {
    const top = this.optionsAt(point, shift)[0];
    this.parts.selection.clear();
    if (top !== undefined) {
      this.choose(top);
    }
  }

  // takes an option up: queues its command, and selects or clears the item to use
  private choose(option: MenuOption): void {
    const { selection, timeline } = this.parts;
    selection.choose(option, timeline.shownInventory);
    option.act?.();
    // as in the client, a spell cast on items opens the inventory (client script 2617)
    if (option.selectSpell !== undefined) {
      this.parts.gui()?.showTab("inventory");
    }
    if (option.command !== null) {
      timeline.push(withCtrl(option.command, this.ctrl));
    }
  }

  // the client's menu once the interface has loaded, else the page's own
  private openMenu(point: Point, options: readonly MenuOption[], shift: boolean): void {
    const entries = menuEntries(options, (option) => this.choose(option));
    const t = this.tileAt(point);
    if (shift && t !== null) {
      const bounds = this.area.getBoundingClientRect();
      entries.push(...markingEntries(this.parts, t, { x: bounds.left + point.x, y: bounds.top + point.y }));
    }
    const gui = this.parts.gui();
    if (gui === null) {
      this.menu.open(entries, point.x, point.y);
    } else {
      gui.openMenu(entries, point);
    }
  }

  private zoom(event: WheelEvent): void {
    event.preventDefault();
    if (this.parts.gui()?.scroll(this.pointIn(event), Math.sign(event.deltaY))) {
      return;
    }
    this.parts.views.active.zoom(-Math.sign(event.deltaY));
  }

  /** Returns the options at a point with the item chosen to use, or none, e.g. where a replayed click lands. */
  optionsWith(point: Point, used: Used | null, shift: boolean): MenuOption[] {
    if (used !== null && "spell" in used) {
      return this.optionsAt(point, shift, { slot: null, item: null, spell: used.spell });
    }
    return this.optionsAt(point, shift, { slot: used?.slot ?? null, item: used?.item ?? null, spell: null });
  }

  private optionsAt(point: Point, shift: boolean, chosen: Chosen = this.chosen()): MenuOption[] {
    const { timeline, gui } = this.parts;
    const covering = gui();
    if (covering?.covers(point)) {
      const options = covering.optionsAt(point, {
        game: timeline.game,
        slots: timeline.shownInventory,
        shift,
        seat: timeline.seat,
        selectedSlot: chosen.slot,
        selectedSpell: chosen.spell,
        player: timeline.player,
        clicks: timeline.pending,
        look: (yaw) => this.parts.views.active.faceYaw(yaw),
      });
      return options;
    }
    const selected = chosen.item;
    const { display } = this.parts;
    const role = SEAT_ROLES[timeline.seat];
    // the client doesn't list the player's own model
    const targets = this.parts.views.active
      .targetsAt(point, timeline.game, { player: timeline.player })
      .filter(
        (target) => target.kind !== "player" || timeline.game.participants[target.index]?.player !== timeline.player,
      );
    const options = menuOptions(timeline.game, targets, this.tileAt(point), {
      viewer: timeline.player,
      selected,
      collapseGroundItems: display.collapseGroundItems,
      calledEgg: display.highlightCalledEgg
        ? heardItem(timeline.game, timeline.player, display.callAlwaysVisible)
        : null,
      healerInfo: display.showHealerMenuInfo ? display : null,
      attackOption: attackOptionFor(role, display.npcAttackOptions),
      canOperate: (target) => roleOperates(role, target),
    });
    if (chosen.spell !== null && isNpcSpell(chosen.spell)) {
      return npcSpellOptions(timeline.game, targets, chosen.spell, {
        healerInfo: display.showHealerMenuInfo ? display : null,
      });
    }
    // alchemy only targets items, so the game view just offers walking
    if (chosen.spell !== null) {
      return options.filter((option) => option.command?.type === "walk");
    }
    return shift ? shiftWalk(options) : options;
  }

  private chosen(): Chosen {
    const { current, spell } = this.parts.selection;
    return { slot: current?.slot ?? null, item: current?.item ?? null, spell };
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
