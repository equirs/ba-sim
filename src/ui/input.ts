import { heardItem } from "../sim/horn-calls";
import type { ClientGui } from "../gui/client-gui";
import type { LosMarker } from "../markers/los-marker";
import type { TileMarkers } from "../markers/tile-markers";
import type { Point } from "../render/camera";
import type { HealerInfoOptions } from "../render/healer-info";
import type { ClickTarget, DisplayOptions } from "../render/view";
import type { ViewSwitch } from "../render/view-switch";
import type { Timeline } from "../timeline";
import type { UseOn } from "../sim/commands";
import type { Role } from "../sim/game";
import { SEAT_ROLES } from "../sim/scroll-order";
import type { Tile } from "../sim/tile";
import { ContextMenu, type MenuEntry } from "./context-menu";
import { highlightedTarget } from "./interact-highlight";
import type { ItemSelection } from "./item-selection";
import { losEntry, markerEntries, markerScope } from "./marker-menu";
import { menuOptions, type MenuOption } from "./menu-options";

export interface ViewInputParts {
  readonly views: ViewSwitch;
  readonly timeline: Timeline;
  readonly markers: TileMarkers;
  readonly los: LosMarker;
  readonly display: HealerInfoOptions &
    Pick<
      DisplayOptions,
      | "showGroundMarkers"
      | "showMarkedLos"
      | "takeMeatBelowWorms"
      | "collapseGroundItems"
      | "highlightCalledEgg"
      | "showHealerMenuInfo"
      | "callAlwaysVisible"
    >;
  readonly selection: ItemSelection;
  /** The client's interface, once loaded. */
  readonly gui: () => ClientGui | null;
}

/**
 * Turns clicks on the views into queued commands, with OSRS left-click and right-click menu behavior. The client's
 * interface takes clicks where it covers the view: its inventory items can be dragged to other slots, and a click on
 * its minimap walks there. Shift makes a left-click on a tile walk, and adds RuneLite's "Mark Tile" option and a
 * "Mark LOS" option to the right-click menu.
 */
export class ViewInput {
  private readonly menu: ContextMenu;
  private pointer: { readonly point: Point; readonly shift: boolean } | null = null;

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
  hoveredTarget(): UseOn | null {
    const menu = this.parts.gui()?.menu;
    const line = menu?.isOpen && this.point !== null ? (menu.entryAt(this.point) ?? menu.topEntry) : this.options()[0];
    return line?.command?.type === "interact" ? highlightedTarget(line.command.target) : null;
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
      // the client ends a selection on any line it runs, Cancel included
      if (entry !== null) {
        this.parts.selection.clear();
      }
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
      this.parts.selection.clear();
      return true;
    }
    // a click on the minimap walks there at once, without a menu option
    const mapped = gui.minimapTileAt(point);
    if (mapped !== null) {
      this.parts.selection.clear();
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
      timeline.push(option.command);
    }
  }

  // the client's menu once the interface has loaded, else the page's own
  private openMenu(point: Point, options: readonly MenuOption[], shift: boolean): void {
    const entries: MenuEntry[] = options.map((option) => ({
      action: option.action,
      target: option.target,
      ...(option.using === undefined ? {} : { using: option.using }),
      ...(option.command === null ? {} : { command: option.command }),
      select: () => {
        this.choose(option);
      },
    }));
    const t = this.tileAt(point);
    if (shift && t !== null) {
      entries.push(...this.markingEntries(t, point));
    }
    const gui = this.parts.gui();
    if (gui === null) {
      this.menu.open(entries, point.x, point.y);
    } else {
      gui.openMenu(entries, point);
    }
  }

  private markingEntries(t: Tile, point: Point): MenuEntry[] {
    const { display, markers, los, timeline } = this.parts;
    const { region } = timeline.game;
    const place = { region, tile: t, ...markerScope(timeline) };
    const bounds = this.area.getBoundingClientRect();
    const pagePoint = { x: bounds.left + point.x, y: bounds.top + point.y };
    return [
      ...(display.showGroundMarkers ? markerEntries(markers, place, pagePoint) : []),
      ...(display.showMarkedLos ? [losEntry(los, region, t)] : []),
    ];
  }

  private zoom(event: WheelEvent): void {
    event.preventDefault();
    if (this.parts.gui()?.scroll(this.pointIn(event), Math.sign(event.deltaY))) {
      return;
    }
    this.parts.views.active.zoom(-Math.sign(event.deltaY));
  }

  private optionsAt(point: Point, shift: boolean): MenuOption[] {
    const { timeline, gui } = this.parts;
    const covering = gui();
    if (covering?.covers(point)) {
      return covering.optionsAt(point, {
        game: timeline.game,
        slots: timeline.shownInventory,
        shift,
        seat: timeline.seat,
        selectedSlot: this.parts.selection.slot,
        selectedSpell: this.parts.selection.spell,
        player: timeline.player,
      });
    }
    const selected = this.parts.selection.current?.item ?? null;
    const targets = this.parts.views.active
      .targetsAt(point, timeline.game, { player: timeline.player, withScenery: selected !== null })
      .filter((target) => this.canTarget(target, selected !== null));
    const options = menuOptions(timeline.game, targets, this.tileAt(point), {
      selected,
      takeMeatBelowWorms: this.parts.display.takeMeatBelowWorms,
      collapseGroundItems: this.parts.display.collapseGroundItems,
      calledEgg: this.parts.display.highlightCalledEgg
        ? heardItem(timeline.game, timeline.player, this.parts.display.callAlwaysVisible)
        : null,
      healerInfo: this.parts.display.showHealerMenuInfo ? this.parts.display : null,
    });
    // alchemy only targets items, so the game view just offers walking
    if (this.parts.selection.spell !== null) {
      return options.filter((option) => option.command?.type === "walk");
    }
    return shift ? shiftWalk(options) : options;
  }

  // the client doesn't list the player's own model, and any role can use an item on anything
  private canTarget(target: ClickTarget, using: boolean): boolean {
    const { game, player, seat } = this.parts.timeline;
    if (target.kind === "player" && game.participants[target.index]?.player === player) {
      return false;
    }
    return using || roleCanClick(SEAT_ROLES[seat], target);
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
  const walk = options.find((option) => option.command?.type === "walk");
  return walk === undefined ? [...options] : [walk, ...options.filter((option) => option !== walk)];
}

// only the defender stocks from their dispenser and fixes traps, and only healers use poisoned food
function roleCanClick(role: Role, target: ClickTarget): boolean {
  switch (target.kind) {
    case "ground-items":
    case "egg-launcher":
      return true;
    case "dispenser":
    case "trap":
      return role === "defender";
    case "healer-dispenser":
    case "healer":
      return role === "healer";
    case "egg-hopper":
    case "converter":
      return role === "collector";
    case "attacker-dispenser":
    case "fighter":
    case "ranger":
      return role === "attacker";
    default:
      return false;
  }
}
