import type { Point } from "../render/camera";
import type { ClientLayout } from "../render/view";
import { applyLoadout, type AttackerLoadout } from "../sim/attacker-loadout";
import { ITEM_NAMES, isArmour, isGear, type ItemKind } from "../sim/items";
import { Player } from "../sim/player";
import { tile } from "../sim/tile";
import type { LoadoutEditor, LoadoutPlace } from "../ui/loadout-editor";
import type { MenuOption } from "../ui/menu-options";
import { drawStoneButton } from "./equipment-tab";
import { itemIcon } from "./gui-assets";
import type { GuiCanvas, Size } from "./gui-canvas";
import type { Rect } from "./side-panel-layout";
import { mainModalOrigin } from "./viewport";

/** What the loadout window's buttons do. */
export type LoadoutButton = "save" | "reset" | "cancel";

// the window in the main modal slot, its item list, and its buttons along the bottom
const BOX: Rect = { x: 16, y: 16, width: 480, height: 302 };
const LIST = { x: 31, y: 48, columns: 10, pitchX: 46, pitchY: 40 };
const ICON: Size = { width: 36, height: 32 };
const HINT_Y = 230;
const BUTTONS: readonly { readonly name: LoadoutButton; readonly label: string; readonly rect: Rect }[] = [
  { name: "save", label: "Save", rect: { x: 106, y: 262, width: 90, height: 36 } },
  { name: "reset", label: "Reset", rect: { x: 211, y: 262, width: 90, height: 36 } },
  { name: "cancel", label: "Cancel", rect: { x: 316, y: 262, width: 90, height: 36 } },
];
const COLORS = { background: "rgba(62, 53, 41, 0.92)", border: "#000000", title: "#ff981f", text: "#ffffff" };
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

  constructor(readonly editor: LoadoutEditor) {}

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

  /** Starts holding the item at the place, if there is one. */
  pressAt(place: LoadoutPlace | null, point: Point): void {
    this.press = place !== null && this.editor.itemAt(place) !== null ? { place, from: point, at: point } : null;
  }

  movePointer(point: Point): void {
    if (this.press !== null) {
      this.press.at = point;
    }
  }

  /** Drops the held item on the place, or clicks it if the pointer barely moved. */
  release(place: LoadoutPlace | null): void {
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
    const button = BUTTONS.find(({ rect }) => inRect(at, rect));
    if (button !== undefined) {
      return button.name;
    }
    const index = this.editor.items.findIndex((_, i) => inRect(at, { ...cell(i), ...ICON }));
    const item = this.editor.items[index];
    return inRect(at, BOX) ? { kind: "list", item: item ?? null } : null;
  }

  /** Returns the hover option for a part of the window or a held place in the tabs. */
  optionsAt(part: LoadoutPlace | LoadoutButton | null): MenuOption[] {
    if (part === null) {
      return [];
    }
    if (typeof part === "string") {
      return [{ action: BUTTONS.find(({ name }) => name === part)!.label, target: null, command: null }];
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
    this.editor.items.forEach((item, i) => {
      const corner = cell(i);
      ctx.drawImage(itemIcon(assets, item, 1), origin.x + corner.x, origin.y + corner.y);
    });
    const hint = "Drag items into the inventory or equipment, and out of them to remove them.";
    const plain = assets.fonts.plain12;
    plain.draw(ctx, [{ text: hint, color: COLORS.text }], {
      x: centered(box, plain.width(hint)),
      y: origin.y + HINT_Y,
    });
    for (const { label, rect } of BUTTONS) {
      const at = { ...rect, x: origin.x + rect.x, y: origin.y + rect.y };
      drawStoneButton(canvas, at);
      const y = at.y + Math.trunc((rect.height + plain.ascent) / 2) - 1;
      plain.draw(ctx, [{ text: label, color: COLORS.title }], { x: centered(at, plain.width(label)), y });
    }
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

function cell(index: number): Point {
  return {
    x: LIST.x + (index % LIST.columns) * LIST.pitchX,
    y: LIST.y + Math.floor(index / LIST.columns) * LIST.pitchY,
  };
}

function local(view: Size, layout: ClientLayout, point: Point): Point {
  const origin = mainModalOrigin(view, layout);
  return { x: point.x - origin.x, y: point.y - origin.y };
}

function inRect(point: Point, { x, y, width, height }: Rect): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}

function centered({ x, width }: Rect, textWidth: number): number {
  return x + Math.trunc((width - textWidth) / 2);
}
