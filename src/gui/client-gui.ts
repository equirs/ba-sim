import type { Point } from "../render/camera";
import type { DisplayOptions } from "../render/view";
import type { Game } from "../sim/game";
import { isFood, ITEM_NAMES, type ItemKind } from "../sim/items";
import type { MenuEntry } from "../ui/context-menu";
import { ItemDrag } from "../ui/item-drag";
import type { MenuOption } from "../ui/menu-options";
import { drawBaWidget } from "./ba-widget";
import { ClickCross } from "./click-cross";
import type { GuiAssets } from "./gui-assets";
import { drawCursorTooltip, drawMouseover } from "./mouseover";
import { RightClickMenu } from "./right-click-menu";
import { drawSidePanel, inSidePanel, slotAt } from "./side-panel";
import type { GuiCanvas, Size } from "./gui-canvas";

type Slots = readonly (ItemKind | null)[];

/**
 * Draws the client's interface over the game view in the resizable classic layout: the click cross, the defender's
 * interface, the side panel's inventory, the right-click menu and both mouseover tooltips. It finds the options under the pointer where it
 * covers the view.
 */
export class ClientGui {
  readonly canvas: HTMLCanvasElement;
  readonly menu: RightClickMenu;
  readonly drag = new ItemDrag();
  readonly cross = new ClickCross();
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    area: HTMLElement,
    private readonly assets: GuiAssets,
    private readonly display: DisplayOptions,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "view__gui";
    area.append(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.menu = new RightClickMenu(assets.fonts.bold12);
  }

  /** Opens the right-click menu at the point. */
  openMenu(entries: readonly MenuEntry[], point: Point): void {
    this.menu.open(entries, point, this.size());
  }

  /** Returns whether the interface covers the point, so clicks there don't reach the game view. */
  covers(point: Point): boolean {
    return inSidePanel(this.size(), point);
  }

  slotAt(point: Point): number | null {
    return slotAt(this.size(), point);
  }

  /** Returns the options of the interface under the point, for the inventory as shown. */
  optionsAt(slots: Slots, point: Point, shift: boolean): MenuOption[] {
    const slot = this.slotAt(point);
    return slot === null ? [] : slotOptions(slots, slot, shift);
  }

  /** Draws the interface, with tooltips for the options under the pointer while the menu is closed. */
  render(game: Game, slots: Slots, pointer: Point | null, options: readonly MenuOption[]): void {
    const view = this.size();
    const ratio = window.devicePixelRatio || 1;
    if (this.canvas.width !== Math.round(view.width * ratio) || this.canvas.height !== Math.round(view.height * ratio)) {
      this.canvas.width = Math.round(view.width * ratio);
      this.canvas.height = Math.round(view.height * ratio);
    }
    const canvas: GuiCanvas = { ctx: this.ctx, assets: this.assets, view };
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // the client's art is pixel art, so it scales without blurring
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, view.width, view.height);
    // the client draws the cross with the game view, under its interfaces
    this.cross.draw(canvas, performance.now());
    drawBaWidget(canvas, game);
    const highlighted = this.display.highlightCalledFood ? game.call : null;
    drawSidePanel(canvas, { slots, held: this.drag.held, highlighted });
    if (this.menu.isOpen) {
      this.menu.draw(canvas, pointer);
      return;
    }
    drawMouseover(canvas, options);
    if (pointer !== null) {
      drawCursorTooltip(canvas, options, pointer);
    }
  }

  private size(): Size {
    return { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
  }
}

// a defender swaps food to drop on left-click and destroy on shift-click; the horn's calls aren't simulated
function slotOptions(slots: Slots, slot: number, shift: boolean): MenuOption[] {
  const item = slots[slot];
  if (item === null || item === undefined || item === "horn") {
    return [];
  }
  const target = { name: ITEM_NAMES[item], kind: "item" } as const;
  const drop: MenuOption = { action: "Drop", target, command: { type: "drop", slot } };
  if (!isFood(item)) {
    return [drop];
  }
  const destroy: MenuOption = { action: "Destroy", target, command: { type: "destroy", slot } };
  return shift ? [destroy, drop] : [drop, destroy];
}
