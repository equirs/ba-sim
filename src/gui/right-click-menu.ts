import type { Point } from "../render/camera";
import type { MenuEntry } from "../ui/context-menu";
import type { BitmapFont } from "./bitmap-font";
import type { GuiCanvas, Size } from "./gui-canvas";
import { menuRuns, WHITE } from "./menu-text";

// the client's menu: a brown box with a black title bar and a black border around its lines, from Client.drawMenu
const BROWN = "#5d5447";
const BLACK = "#000000";
const HOVERED = "#ffff00";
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

const CANCEL: MenuEntry = { action: "Cancel", target: null, select: () => {} };

interface OpenMenu {
  readonly entries: readonly MenuEntry[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The client's right-click menu, drawn on the interface canvas. Its last line is always Cancel. */
export class RightClickMenu {
  private shown: OpenMenu | null = null;

  constructor(private readonly font: BitmapFont) {}

  get isOpen(): boolean {
    return this.shown !== null;
  }

  /** Opens the menu centered on the point and kept inside the view, as the client places it. */
  open(entries: readonly MenuEntry[], point: Point, view: Size): void {
    const lines = [...entries, CANCEL];
    const widest = Math.max(this.font.width(TITLE), ...lines.map((line) => this.textWidth(line)));
    const width = widest + PADDING;
    const height = lines.length * LINE_HEIGHT + FRAME_HEIGHT;
    const x = clamp(point.x - width / 2, 0, view.width - width);
    const y = clamp(point.y, 0, view.height - height);
    this.shown = { entries: lines, x: Math.round(x), y: Math.round(y), width, height };
  }

  close(): void {
    this.shown = null;
  }

  /** Returns the line under the point, if any. */
  entryAt(point: Point): MenuEntry | null {
    const menu = this.shown;
    return menu?.entries.find((_, i) => hovers(menu, i, point)) ?? null;
  }

  /** The menu's top line, which is its left-click option. */
  get topEntry(): MenuEntry | null {
    return this.shown?.entries[0] ?? null;
  }

  /** Returns whether the point is close enough to the menu to keep it open. */
  isNear(point: Point): boolean {
    const menu = this.shown;
    return (
      menu !== null &&
      point.x >= menu.x - CLOSE_MARGIN &&
      point.x <= menu.x + menu.width + CLOSE_MARGIN &&
      point.y >= menu.y - CLOSE_MARGIN &&
      point.y <= menu.y + menu.height + CLOSE_MARGIN
    );
  }

  draw({ ctx }: GuiCanvas, pointer: Point | null): void {
    const menu = this.shown;
    if (menu === null) {
      return;
    }
    const { x, y, width, height } = menu;
    ctx.fillStyle = BROWN;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = BLACK;
    ctx.fillRect(x + 1, y + 1, width - 2, 16);
    ctx.strokeStyle = BLACK;
    ctx.strokeRect(x + 1.5, y + 18.5, width - 3, height - 20);
    this.font.draw(ctx, [{ text: TITLE, color: BROWN }], { x: x + TEXT_INSET, y: y + 14 }, false);
    menu.entries.forEach((entry, i) => {
      const color = pointer !== null && hovers(menu, i, pointer) ? HOVERED : WHITE;
      this.font.draw(ctx, menuRuns(entry, color), { x: x + TEXT_INSET, y: y + baseline(i) });
    });
  }

  private textWidth(entry: MenuEntry): number {
    return this.font.width(
      menuRuns(entry)
        .map((run) => run.text)
        .join(""),
    );
  }
}

function baseline(line: number): number {
  return FIRST_BASELINE + line * LINE_HEIGHT;
}

function hovers(menu: OpenMenu, line: number, point: Point): boolean {
  const y = menu.y + baseline(line);
  return point.x > menu.x && point.x < menu.x + menu.width && point.y > y - HOVER_ABOVE && point.y < y + HOVER_BELOW;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
