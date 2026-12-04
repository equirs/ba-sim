import type { Point } from "../render/camera";
import type { MenuEntry } from "../ui/menus/context-menu";
import type { BitmapFont } from "./bitmap-font";
import type { GuiCanvas, Size } from "./gui-canvas";
import { menuRuns, WHITE } from "./menu-text";
import type { TextRun } from "../render/text-run";

// the client's menu: a brown box with a black title bar and a black border around its lines, from Client.drawMenu
const BROWN = "#5d5447";
const BLACK = "#000000";
const HOVERED = "#ffff00";
const OPAQUE = 255;
const TITLE = "Choose Option";
const LINE_HEIGHT = 15;
// the title bar and borders around the lines, and the text's inset from the left
const FRAME_HEIGHT = 22;
const TEXT_INSET = 3;
const PADDING = 8;
// the first line's baseline below the menu's top, and how far a line's hover area reaches above and below its baseline
const FIRST_BASELINE = 31;
const HOVER_ABOVE = 13;
const HOVER_BELOW = 3;
// how far the pointer can stray outside the menu before it closes
const CLOSE_MARGIN = 10;
// how long the pointer rests on another line before an open submenu closes
const SUBMENU_SWITCH_MS = 300;

type LineStyle = (entries: readonly MenuEntry[]) => readonly MenuEntry[];

const CANCEL: MenuEntry = { action: "Cancel", target: null, select: () => {} };

interface MenuBox {
  readonly title: string;
  readonly entries: readonly MenuEntry[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface OpenSubmenu {
  readonly line: number;
  readonly box: MenuBox;
}

/** The client's right-click menu, drawn on the interface canvas. Its last line is always Cancel. */
export class RightClickMenu {
  private shown: MenuBox | null = null;
  private view: Size = { width: 0, height: 0 };
  private submenu: OpenSubmenu | null = null;
  private nextLine: { readonly line: number; readonly at: number } | null = null;

  constructor(private readonly font: BitmapFont) {}

  get isOpen(): boolean {
    return this.shown !== null;
  }

  /** Opens the menu centered on the point and kept inside the view, as the client places it. */
  open(entries: readonly MenuEntry[], point: Point, view: Size): void {
    this.close();
    this.view = view;
    const lines = [...entries, CANCEL];
    const { width, height } = this.sizeOf(TITLE, lines);
    const x = clamp(point.x - width / 2, 0, view.width - width);
    const y = clamp(point.y, 0, view.height - height);
    this.shown = { title: TITLE, entries: lines, x: Math.round(x), y: Math.round(y), width, height };
  }

  close(): void {
    this.shown = null;
    this.submenu = null;
    this.nextLine = null;
  }

  /** Opens or closes the submenu for the pointer. A line with a submenu opens it at once, unless another is open. */
  hover(point: Point, now: number): void {
    const menu = this.shown;
    if (menu === null || (this.submenu !== null && isNearBox(this.submenu.box, point))) {
      return;
    }
    const line = menu.entries.findIndex((_, i) => hovers(menu, i, point));
    if (line === -1 || line === this.submenu?.line) {
      return;
    }
    if (this.nextLine?.line !== line) {
      this.nextLine = { line, at: now + (this.submenu === null ? 0 : SUBMENU_SWITCH_MS) };
    }
    if (this.nextLine.at <= now) {
      this.nextLine = null;
      this.submenu = this.submenuOf(menu, line);
    }
  }

  /** Returns the line under the point, if any, with the submenu's lines on top. */
  entryAt(point: Point): MenuEntry | null {
    const box = this.submenu?.box;
    const line = box?.entries.find((_, i) => hovers(box, i, point));
    const menu = this.shown;
    return line ?? menu?.entries.find((_, i) => hovers(menu, i, point)) ?? null;
  }

  /** Returns a point on the line, e.g. where a replayed click hovers it, or null if the menu has no such line. */
  pointOnLine(line: number): Point | null {
    const menu = this.shown;
    if (menu === null || line < 0 || line >= menu.entries.length) {
      return null;
    }
    return { x: menu.x + menu.width / 2, y: menu.y + baseline(line) - (HOVER_ABOVE - HOVER_BELOW) / 2 };
  }

  /** The menu's top line, which is its left-click option. */
  get topEntry(): MenuEntry | null {
    return this.shown?.entries[0] ?? null;
  }

  /** Returns whether the point is close enough to the menu or its submenu to keep them open. */
  isNear(point: Point): boolean {
    return (
      (this.shown !== null && isNearBox(this.shown, point)) ||
      (this.submenu !== null && isNearBox(this.submenu.box, point))
    );
  }

  /**
   * Draws the menu, with its lines restyled each frame, e.g. by a call change while it stays open. The alpha (0 to 255)
   * applies to the boxes only, as in the client's drawOriginalMenu.
   */
  draw(canvas: GuiCanvas, pointer: Point | null, style: LineStyle = (entries) => entries, alpha = OPAQUE): void {
    if (this.shown !== null) {
      this.drawBox(canvas, { ...this.shown, entries: style(this.shown.entries) }, pointer, alpha);
    }
    if (this.submenu !== null) {
      this.drawBox(canvas, { ...this.submenu.box, entries: style(this.submenu.box.entries) }, pointer, alpha);
    }
  }

  private drawBox({ ctx }: GuiCanvas, menu: MenuBox, pointer: Point | null, alpha: number): void {
    const { x, y, width, height } = menu;
    ctx.save();
    ctx.globalAlpha = alpha / OPAQUE;
    ctx.fillStyle = BROWN;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = BLACK;
    ctx.fillRect(x + 1, y + 1, width - 2, 16);
    ctx.strokeStyle = BLACK;
    ctx.strokeRect(x + 1.5, y + 18.5, width - 3, height - 20);
    ctx.restore();
    this.font.draw(ctx, [{ text: menu.title, color: BROWN }], { x: x + TEXT_INSET, y: y + 14 }, false);
    menu.entries.forEach((entry, i) => {
      const color = pointer !== null && hovers(menu, i, pointer) ? HOVERED : WHITE;
      this.font.draw(ctx, lineRuns(entry, color), { x: x + TEXT_INSET, y: y + baseline(i) });
    });
  }

  // beside the parent menu, on its left when the right has no room, as the client places it
  private submenuOf(menu: MenuBox, line: number): OpenSubmenu | null {
    const parent = menu.entries[line];
    if (parent?.submenu === undefined) {
      return null;
    }
    const title = parent.target?.name ?? "";
    const { width, height } = this.sizeOf(title, parent.submenu);
    const right = menu.x + menu.width;
    const x = right + width > this.view.width ? Math.max(menu.x - width, 0) : right;
    const y = clamp(menu.y + line * LINE_HEIGHT, 0, this.view.height - height);
    return { line, box: { title, entries: parent.submenu, x, y, width, height } };
  }

  private sizeOf(title: string, lines: readonly MenuEntry[]): Size {
    const widest = Math.max(this.font.width(title), ...lines.map((line) => this.textWidth(line)));
    return { width: widest + PADDING, height: lines.length * LINE_HEIGHT + FRAME_HEIGHT };
  }

  private textWidth(entry: MenuEntry): number {
    return this.font.width(
      lineRuns(entry, WHITE)
        .map((run) => run.text)
        .join(""),
    );
  }
}

function lineRuns(entry: MenuEntry, color: string): TextRun[] {
  const runs = menuRuns(entry, color);
  return entry.submenu === undefined ? runs : [...runs, { text: " >", color }];
}

function baseline(line: number): number {
  return FIRST_BASELINE + line * LINE_HEIGHT;
}

function hovers(menu: MenuBox, line: number, point: Point): boolean {
  const y = menu.y + baseline(line);
  return point.x > menu.x && point.x < menu.x + menu.width && point.y > y - HOVER_ABOVE && point.y < y + HOVER_BELOW;
}

function isNearBox(menu: MenuBox, point: Point): boolean {
  return (
    point.x >= menu.x - CLOSE_MARGIN &&
    point.x <= menu.x + menu.width + CLOSE_MARGIN &&
    point.y >= menu.y - CLOSE_MARGIN &&
    point.y <= menu.y + menu.height + CLOSE_MARGIN
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
