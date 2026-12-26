import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import { applyLoadout, type AttackerLoadout } from "../../sim/player/attacker-loadout";
import { ITEM_NAMES, isArmour, isGear, type ItemKind } from "../../sim/items/items";
import { Player } from "../../sim/player/player";
import { tile } from "../../sim/tile";
import type { LoadoutEditor, LoadoutPlace } from "../../ui/setup/loadout-editor";
import type { MenuOption } from "../../ui/menus/menu-options";
import { drawStoneButton } from "../tabs/equipment-tab";
import { itemIcon } from "../gui-assets";
import type { GuiCanvas, Size } from "../gui-canvas";
import { ICON, inRect, LoadoutList } from "./loadout-list";
import type { Rect } from "../tabs/side-panel-layout";
import { CLOSE_BUTTON_SPRITES } from "../sprites";
import { mainModalOrigin } from "../viewport";

/** What the loadout window's buttons do. */
export type LoadoutButton = "save" | "reset" | "close";

// the window in the main modal slot, and its buttons along the bottom
const BOX: Rect = { x: 16, y: 16, width: 480, height: 302 };
const HINT_Y = 264;
const BUTTONS: readonly { readonly name: LoadoutButton; readonly rect: Rect }[] = [
  { name: "save", rect: { x: 158, y: 276, width: 90, height: 26 } },
  { name: "reset", rect: { x: 263, y: 276, width: 90, height: 26 } },
];
// the client's square close button, as the stone tablet's, in the top-right corner
const CLOSE: Rect = { x: BOX.x + BOX.width - 30, y: BOX.y + 4, width: 26, height: 23 };
const CLOSE_SPRITES = CLOSE_BUTTON_SPRITES.tablet;
const LABELS: Readonly<Record<LoadoutButton, string>> = { save: "Save", reset: "Reset", close: "Close" };
// the page's colors, since the client has no such window
const COLORS = { background: "rgba(62, 53, 41, 0.92)", border: "#000000", title: "#f1e6cb", text: "#ffffff" };
// a press moves this far before it drags, as in the client
const DRAG_DISTANCE = 5;
const TITLES = { main: "Main attacker's loadout", second: "2nd attacker's loadout" } as const;

/** Where an item was pressed, and where the pointer is now. */
interface Press {
  readonly place: LoadoutPlace;
  readonly from: Point;
  at: Point;
}

/**
 * The loadout window over the game view: a list of the items the seat can bring, which drag into the inventory and
 * equipment tabs, and out of the side panel to remove them. The tabs show the loadout while it is open.
 */
export class LoadoutWindow {
  private press: Press | null = null;
  private previewOf: AttackerLoadout | null = null;
  private preview: Player | null = null;
  private readonly list: LoadoutList;
  // the main modal slot's corner at the last scrollbar press, which places a dragged thumb
  private origin: Point = { x: 0, y: 0 };

  constructor(readonly editor: LoadoutEditor) {
    this.list = new LoadoutList(editor.items);
  }

  /** A player dressed in the loadout, whose inventory and equipment the tabs show. */
  get player(): Player {
    const loadout = this.editor.loadout;
    if (this.preview === null || JSON.stringify(loadout) !== JSON.stringify(this.previewOf)) {
      this.preview = new Player(tile(0, 0));
      applyLoadout(this.preview, loadout);
      this.previewOf = loadout;
    }
    return this.preview;
  }

  /** The item held in an inventory slot and how far it has moved, which the inventory draws dragged. */
  get heldSlot(): { readonly slot: number; readonly offset: Point } | null {
    const press = this.press;
    if (press?.place.kind !== "inventory" || !dragging(press)) {
      return null;
    }
    return { slot: press.place.slot, offset: { x: press.at.x - press.from.x, y: press.at.y - press.from.y } };
  }

  /** Returns whether the window covers the point. */
  covers(view: Size, layout: ClientLayout, point: Point): boolean {
    return inRect(local(view, layout, point), BOX);
  }

  /** Scrolls the item list by wheel notches if the window covers the point, and returns whether it does. */
  scroll(view: Size, layout: ClientLayout, point: Point, notches: number): boolean {
    const over = this.covers(view, layout, point);
    if (over) {
      this.list.scroll(notches);
    }
    return over;
  }

  /** Presses the list's scrollbar at the point, if it covers it, and returns whether it does. */
  pressScrollbar(view: Size, layout: ClientLayout, point: Point): boolean {
    this.origin = mainModalOrigin(view, layout);
    return this.list.pressScrollbar(local(view, layout, point));
  }

  /** Starts holding the item at the place, if there is one. */
  pressAt(place: LoadoutPlace | null, point: Point): void {
    this.press = place !== null && this.editor.itemAt(place) !== null ? { place, from: point, at: point } : null;
  }

  movePointer(point: Point): void {
    this.list.dragThumb({ x: point.x - this.origin.x, y: point.y - this.origin.y });
    if (this.press !== null) {
      this.press.at = point;
    }
  }

  /** Drops the held item on the place, or clicks it if the pointer barely moved. Lets go of the scrollbar's thumb. */
  release(place: LoadoutPlace | null): void {
    this.list.releaseThumb();
    const press = this.press;
    this.press = null;
    if (press === null) {
      return;
    }
    if (!dragging(press)) {
      this.editor.click(press.place);
    } else if (place !== null) {
      this.editor.move(press.place, place);
    }
  }

  /** Returns the list item or button under the point. */
  partAt(view: Size, layout: ClientLayout, point: Point): LoadoutPlace | LoadoutButton | null {
    const at = local(view, layout, point);
    if (inRect(at, CLOSE)) {
      return "close";
    }
    const button = BUTTONS.find(({ rect }) => inRect(at, rect));
    if (button !== undefined) {
      return button.name;
    }
    return inRect(at, BOX) ? { kind: "list", item: this.list.itemAt(at) } : null;
  }

  /** Returns the hover option for a part of the window or a held place in the tabs. */
  optionsAt(part: LoadoutPlace | LoadoutButton | null): MenuOption[] {
    if (part === null) {
      return [];
    }
    if (typeof part === "string") {
      return [{ action: LABELS[part], target: null, command: null }];
    }
    const item = this.editor.itemAt(part);
    if (item === null) {
      return [];
    }
    const target = { name: ITEM_NAMES[item], kind: "item" } as const;
    return [{ action: actionOf(part, item), target, command: null }];
  }

  /** Draws the window, with the dragged item under the pointer. */
  draw(canvas: GuiCanvas, layout: ClientLayout, pointer: Point | null): void {
    const { ctx, assets, view } = canvas;
    const origin = mainModalOrigin(view, layout);
    const box = { ...BOX, x: origin.x + BOX.x, y: origin.y + BOX.y };
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.strokeStyle = COLORS.border;
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1);
    const title = TITLES[this.editor.seat];
    const bold = assets.fonts.bold12;
    bold.draw(ctx, [{ text: title, color: COLORS.title }], { x: centered(box, bold.width(title)), y: box.y + 20 });
    this.list.draw(canvas, origin);
    const hint = "Drag items into the inventory or equipment, and out of them to remove them.";
    const plain = assets.fonts.plain12;
    plain.draw(ctx, [{ text: hint, color: COLORS.text }], {
      x: centered(box, plain.width(hint)),
      y: origin.y + HINT_Y,
    });
    for (const { name, rect } of BUTTONS) {
      const at = { ...rect, x: origin.x + rect.x, y: origin.y + rect.y };
      drawStoneButton(canvas, at);
      const y = at.y + Math.trunc((rect.height + plain.ascent) / 2) - 1;
      plain.draw(ctx, [{ text: LABELS[name], color: COLORS.title }], { x: centered(at, plain.width(LABELS[name])), y });
    }
    const lit = pointer !== null && inRect(local(view, layout, pointer), CLOSE);
    const close = assets.sprites.get(lit ? CLOSE_SPRITES.lit : CLOSE_SPRITES.off)!;
    ctx.drawImage(close, origin.x + CLOSE.x, origin.y + CLOSE.y);
    this.drawHeld(canvas, pointer);
  }

  // the item dragged from the list or the equipment, which the inventory doesn't draw
  private drawHeld({ ctx, assets }: GuiCanvas, pointer: Point | null): void {
    const press = this.press;
    if (press === null || pointer === null || press.place.kind === "inventory" || !dragging(press)) {
      return;
    }
    const item = this.editor.itemAt(press.place);
    if (item !== null) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(itemIcon(assets, item, 1), pointer.x - ICON.width / 2, pointer.y - ICON.height / 2);
      ctx.globalAlpha = 1;
    }
  }
}

function actionOf(place: LoadoutPlace, item: ItemKind): string {
  if (place.kind === "list") {
    return "Add";
  }
  if (place.kind === "worn") {
    return "Remove";
  }
  return isGear(item) ? (isArmour(item) ? "Wear" : "Wield") : "Move";
}

function dragging({ from, at }: Press): boolean {
  return Math.abs(at.x - from.x) >= DRAG_DISTANCE || Math.abs(at.y - from.y) >= DRAG_DISTANCE;
}

function local(view: Size, layout: ClientLayout, point: Point): Point {
  const origin = mainModalOrigin(view, layout);
  return { x: point.x - origin.x, y: point.y - origin.y };
}

function centered({ x, width }: Rect, textWidth: number): number {
  return x + Math.trunc((width - textWidth) / 2);
}
