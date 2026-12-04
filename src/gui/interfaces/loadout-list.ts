import type { Point } from "../../render/camera";
import type { ItemKind } from "../../sim/items/items";
import { itemIcon } from "../gui-assets";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { Rect } from "../tabs/side-panel-layout";
import { drawScrollbar, SCROLLBAR_WIDTH, scrollbarThumb, type ScrollbarPlace } from "../scrollbar";
import { SCROLLBAR_SPRITES } from "../sprites";

// in pixels from the main modal slot: the shown rows of icons on a darker panel, and the scrollbar right of them
const GRID = { x: 41, y: 46, top: 4, columns: 9, rows: 5, pitchX: 46, pitchY: 40 };
const PANEL = { x: 28, y: GRID.y, width: 438, height: GRID.rows * GRID.pitchY };
const PANEL_COLOR = "rgba(0, 0, 0, 0.25)";
const SCROLLBAR = { x: PANEL.x + PANEL.width, y: GRID.y, height: PANEL.height };
const STYLE = { parts: SCROLLBAR_SPRITES.solid, partAlpha: 1, arrowAlpha: 1 };

/** The icon size, which a dragged item draws at too. */
export const ICON: Size = { width: 36, height: 32 };

/**
 * The loadout window's item list, a few rows at a time. The wheel and the scrollbar's arrows scroll a row at a time, and
 * the thumb drags.
 */
export class LoadoutList {
  private topRow = 0;
  // how far below the thumb's top the pointer holds it, while it drags
  private grab: number | null = null;

  constructor(private readonly items: readonly ItemKind[]) {}

  /** Scrolls by wheel notches, kept within the list. */
  scroll(notches: number): void {
    this.topRow = Math.min(Math.max(this.topRow + notches, 0), this.lastTopRow());
  }

  /**
   * Presses the scrollbar at the point, if it covers it, and returns whether it does. An arrow scrolls a row. The thumb
   * starts dragging, and a press on the track moves the thumb's middle there first.
   */
  pressScrollbar(at: Point): boolean {
    const { x, y, height } = SCROLLBAR;
    if (!inRect(at, { x, y, width: SCROLLBAR_WIDTH, height })) {
      return false;
    }
    if (at.y < y + SCROLLBAR_WIDTH || at.y >= y + height - SCROLLBAR_WIDTH) {
      this.scroll(at.y < y + SCROLLBAR_WIDTH ? -1 : 1);
      return true;
    }
    const thumb = scrollbarThumb(this.place());
    const onThumb = at.y >= thumb.y && at.y < thumb.y + thumb.height;
    this.grab = onThumb ? at.y - thumb.y : Math.floor(thumb.height / 2);
    this.dragThumb(at);
    return true;
  }

  /** Moves a dragged thumb with the pointer, scrolling to the nearest row. */
  dragThumb(at: Point): void {
    if (this.grab === null) {
      return;
    }
    const thumb = scrollbarThumb(this.place());
    const free = SCROLLBAR.height - 2 * SCROLLBAR_WIDTH - thumb.height;
    const top = at.y - this.grab - (SCROLLBAR.y + SCROLLBAR_WIDTH);
    const position = free <= 0 ? 0 : Math.min(Math.max(top / free, 0), 1);
    this.topRow = Math.round(position * this.lastTopRow());
  }

  releaseThumb(): void {
    this.grab = null;
  }

  /** Returns the shown item whose icon covers the point. */
  itemAt(at: Point): ItemKind | null {
    return this.shown().find(({ corner }) => inRect(at, { ...corner, ...ICON }))?.item ?? null;
  }

  /** Draws the shown icons and the scrollbar, with the main modal slot's corner at the origin. */
  draw(canvas: GuiCanvas, origin: Point): void {
    canvas.ctx.fillStyle = PANEL_COLOR;
    canvas.ctx.fillRect(origin.x + PANEL.x, origin.y + PANEL.y, PANEL.width, PANEL.height);
    for (const { item, corner } of this.shown()) {
      canvas.ctx.drawImage(itemIcon(canvas.assets, item, 1), origin.x + corner.x, origin.y + corner.y);
    }
    const place = this.place();
    drawScrollbar(canvas, STYLE, { ...place, x: origin.x + place.x, y: origin.y + place.y });
  }

  // the scrollbar's place in the main modal slot
  private place(): ScrollbarPlace {
    const lastTop = this.lastTopRow();
    return {
      ...SCROLLBAR,
      scrollHeight: Math.max(this.rows(), GRID.rows) * GRID.pitchY,
      position: lastTop === 0 ? 0 : this.topRow / lastTop,
    };
  }

  // the items in the shown rows, with each icon's top-left corner
  private shown(): { readonly item: ItemKind; readonly corner: Point }[] {
    const first = this.topRow * GRID.columns;
    return this.items.slice(first, first + GRID.rows * GRID.columns).map((item, i) => ({
      item,
      corner: {
        x: GRID.x + (i % GRID.columns) * GRID.pitchX,
        y: GRID.y + GRID.top + Math.floor(i / GRID.columns) * GRID.pitchY,
      },
    }));
  }

  private rows(): number {
    return Math.ceil(this.items.length / GRID.columns);
  }

  private lastTopRow(): number {
    return Math.max(this.rows() - GRID.rows, 0);
  }
}

export function inRect(point: Point, { x, y, width, height }: Rect): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}
