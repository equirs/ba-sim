import type { Point } from "../../render/camera";
import type { Command } from "../../sim/commands/commands";
import { PRAYERS, type PrayerName } from "../../sim/wave/prayers";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { BitmapFont } from "../bitmap-font";
import { wrapChatText } from "../chat/chat-text";
import { drawOptionsButton, type GuiCanvas } from "../gui-canvas";
import { PRAYER_INFO } from "./prayer-list";
import type { Rect } from "./side-panel-layout";
import { FILTER_BUTTON_SPRITES, PRAYER_SPRITES } from "../sprites";

// the prayer tab (interface 541) as client scripts 547 and 3154 lay it out, in pixels from the tab's content: buttons
// in 5 columns (541.3, 182 wide) spaced so the outer ones touch its edges, and a row along the bottom (541.5)
const GRID = { x: 4, y: 9, width: 182, columns: 5 };
const BUTTON_SIZE = 34;
const PITCH = Math.floor((GRID.width - GRID.columns * BUTTON_SIZE) / (GRID.columns - 1)) + BUTTON_SIZE;
const ICON_INSET = 2;
const TAB_SIZE = { width: 190, height: 261 };
const BOTTOM_ROW = { y: TAB_SIZE.height - 28, height: 28 };
const ROW_ITEM_HEIGHT = 18;
// the points readout: an icon, then the text right of it
const POINTS = { iconWidth: 24, text: "99 / 99" };
const BUTTON_TEXT = "Filters";
const BUTTON_PADDING = 14;
const ORANGE = "#ff981f";
const HOVERED_TEXT = "#ffffff";
// client script 2701: a yellow box under the button, as wide as the grid allows, holding wrapped plain 12 text
const TOOLTIP = { gap: 5, maxTextWidth: GRID.width - 4, fill: "#ffffa0", edge: "#000000", text: "#000000" };
// client script 837: a tooltip shows after 25 client cycles over a button, and at once on the next one within 10 more
const CYCLE_MS = 20;
const TOOLTIP_DELAY_MS = 25 * CYCLE_MS;
const TOOLTIP_LINGER_MS = 10 * CYCLE_MS;

/** What the prayer tab depends on this frame. */
export interface PrayerFrame {
  readonly lit: ReadonlySet<PrayerName>;
  readonly pointer: Point | null;
  readonly now: number;
}

/** Returns the prayers the clicks leave lit. The client lights each click at once, and the tick's server turns all off. */
export function litPrayers(clicks: readonly Command[]): Set<PrayerName> {
  const lit = new Set<PrayerName>();
  for (const command of clicks) {
    if (command.type !== "prayer") {
      continue;
    }
    if (!lit.delete(command.prayer)) {
      lit.add(command.prayer);
    }
  }
  return lit;
}

type FontWidths = Pick<BitmapFont, "width">;

/** The prayer tab, with every prayer unlocked and the tab's filters showing them all. */
export class PrayerTab {
  private readonly tooltip = new TooltipTimer();

  constructor(private readonly fonts: { readonly plain11: FontWidths; readonly plain12: FontWidths }) {}

  /** Returns the options under the point, which is in the view. The Filters button does nothing in the sim. */
  optionsAt(content: Point, point: Point, lit: ReadonlySet<PrayerName>): MenuOption[] {
    const at = { x: point.x - content.x, y: point.y - content.y };
    if (within(this.buttonBox(), at)) {
      return [{ action: BUTTON_TEXT, target: null, command: null }];
    }
    const prayer = prayerAt(at);
    if (prayer === null) {
      return [];
    }
    const action = lit.has(prayer) ? "Deactivate" : "Activate";
    return [{ action, target: { name: prayer, kind: "item" }, command: { type: "prayer", prayer } }];
  }

  draw(canvas: GuiCanvas, content: Point, { lit, pointer, now }: PrayerFrame): void {
    const { ctx, assets } = canvas;
    const at = pointer && { x: pointer.x - content.x, y: pointer.y - content.y };
    PRAYERS.forEach((prayer, i) => {
      const { x, y } = buttonCorner(i);
      if (lit.has(prayer)) {
        ctx.drawImage(assets.sprites.get(PRAYER_SPRITES.glow)!, content.x + x, content.y + y);
      }
      const icon = assets.sprites.get(PRAYER_INFO[prayer].sprite)!;
      ctx.drawImage(icon, content.x + x + ICON_INSET, content.y + y + ICON_INSET);
    });
    this.drawBottomRow(canvas, content, at);
    const tooltip = this.tooltip.update(at && prayerAt(at), now);
    if (tooltip !== null) {
      this.drawTooltip(canvas, content, tooltip);
    }
  }

  private drawBottomRow({ ctx, assets }: GuiCanvas, content: Point, pointer: Point | null): void {
    const { plain11, plain12 } = assets.fonts;
    const y = content.y + this.rowItemTop();
    const left = content.x + this.rowGap();
    ctx.drawImage(assets.sprites.get(PRAYER_SPRITES.points)!, left, y);
    const baseline = plain12.middleBaseline(y, ROW_ITEM_HEIGHT);
    plain12.draw(ctx, [{ text: POINTS.text, color: ORANGE }], { x: left + POINTS.iconWidth, y: baseline });
    const box = this.buttonBox();
    const pieces = FILTER_BUTTON_SPRITES.off;
    drawOptionsButton(ctx, (i) => assets.sprites.get(pieces + i)!, { ...box, x: content.x + box.x, y });
    const color = pointer !== null && within(box, pointer) ? HOVERED_TEXT : ORANGE;
    const x = content.x + box.x + Math.floor((box.width - plain11.width(BUTTON_TEXT)) / 2);
    plain11.draw(ctx, [{ text: BUTTON_TEXT, color }], { x, y: plain11.middleBaseline(y, ROW_ITEM_HEIGHT) });
  }

  private drawTooltip({ ctx, assets }: GuiCanvas, content: Point, prayer: PrayerName): void {
    const font = assets.fonts.plain12;
    const { level, description } = PRAYER_INFO[prayer];
    const lines = `Level ${level}<br>${prayer}<br>${description}`
      .split("<br>")
      .flatMap((part) => wrapChatText(font, part, TOOLTIP.maxTextWidth));
    const width = 4 + Math.max(...lines.map((line) => font.width(line)));
    const height = 7 + font.lineHeight * lines.length;
    const button = buttonCorner(PRAYERS.indexOf(prayer));
    const below = button.y + BUTTON_SIZE + TOOLTIP.gap;
    const x = content.x + Math.min(button.x + TOOLTIP.gap, TAB_SIZE.width - width);
    const y = content.y + (below > TAB_SIZE.height - height ? button.y - height - TOOLTIP.gap : below);
    ctx.fillStyle = TOOLTIP.fill;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = TOOLTIP.edge;
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    const first = font.topBaseline(y + 1);
    lines.forEach((line, i) => {
      font.draw(ctx, [{ text: line, color: TOOLTIP.text }], { x: x + 2, y: first + i * font.lineHeight }, false);
    });
  }

  // the points readout and the Filters button share the row's width in 3 equal gaps (client script 3154)
  private rowGap(): number {
    const points = POINTS.iconWidth + this.fonts.plain12.width(POINTS.text);
    return Math.floor((TAB_SIZE.width - this.buttonWidth() - points) / 3);
  }

  private rowItemTop(): number {
    return BOTTOM_ROW.y + Math.floor((BOTTOM_ROW.height - ROW_ITEM_HEIGHT) / 2);
  }

  private buttonWidth(): number {
    return this.fonts.plain11.width(BUTTON_TEXT) + BUTTON_PADDING;
  }

  private buttonBox(): Rect {
    const width = this.buttonWidth();
    const x = TAB_SIZE.width - this.rowGap() - width;
    return { x, y: this.rowItemTop(), width, height: ROW_ITEM_HEIGHT };
  }
}

/** Shows a prayer's tooltip once the pointer stays on its button long enough (client script 837). */
export class TooltipTimer {
  // varc 1: the time the pointer must stay past before the tooltip shows
  private due = 0;
  private hovered: { readonly prayer: PrayerName; readonly since: number } | null = null;
  private shown: PrayerName | null = null;

  /** Returns the prayer whose tooltip shows, given the prayer under the pointer. Leaving a button hides its tooltip. */
  update(prayer: PrayerName | null, now: number): PrayerName | null {
    // a first frame over a button counts as one cycle
    const elapsed = this.hovered !== null && this.hovered.prayer === prayer ? now - this.hovered.since : CYCLE_MS;
    this.hovered = prayer === null ? null : { prayer, since: now };
    if (this.shown !== prayer) {
      this.shown = null;
    }
    if (prayer === null) {
      return null;
    }
    if (this.due < now + TOOLTIP_DELAY_MS) {
      // each client cycle over the button moves the due time 2 cycles later
      this.due = Math.max(this.due, now) + 2 * elapsed;
      return this.shown;
    }
    this.due = now + TOOLTIP_DELAY_MS + TOOLTIP_LINGER_MS;
    this.shown = prayer;
    return prayer;
  }
}

function prayerAt(at: Point): PrayerName | null {
  const index = PRAYERS.findIndex((_, i) =>
    within({ ...buttonCorner(i), width: BUTTON_SIZE, height: BUTTON_SIZE }, at),
  );
  return PRAYERS[index] ?? null;
}

function buttonCorner(index: number): Point {
  const column = index % GRID.columns;
  const row = Math.floor(index / GRID.columns);
  return { x: GRID.x + column * PITCH, y: GRID.y + row * PITCH };
}

function within({ x, y, width, height }: Rect, point: Point): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}
