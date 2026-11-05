import type { Point } from "../render/camera";
import type { AlchSpell } from "../sim/commands";
import { ALCH_SPELLS, type MenuOption } from "../ui/menu-options";
import type { BitmapFont } from "./bitmap-font";
import { chatRuns, wrapChatText } from "./chat-text";
import { fillTiled, type GuiCanvas } from "./gui-canvas";
import { itemOutline } from "./item-outline";
import type { Rect } from "./side-panel-layout";
import { SPELL_FILTERS, type SpellFilters } from "./spell-filters";
import { isAlchemy } from "./spell-list";
import { placeSpells, SPELL_AREA, type BookOwner, type PlacedSpell } from "./spellbook-layout";
import { FILTER_BORDER_SPRITES, FILTER_BUTTON_SPRITES, SPRITES } from "./sprites";

const ORANGE = "#ff981f";
const DESCRIPTION = "#af6a1a";
const HOVERED_TEXT = "#ffffff";
const SELECTED_OUTLINE = "#ffffff";
const BUTTON_TEXT = "Filters";
// the filter button's row along the tab's bottom (218.207), and the 6 pixel corners of its sprite pieces
const BUTTON_ROW = { y: 244, height: 17 };
const BUTTON_PADDING = 14;
const TAB_WIDTH = 190;
const BUTTON_CORNER = 6;
// the filter panel (218.203), its title's height, and its rows, each with a radio button and a label
const PANEL: Rect = { x: 5, y: 18, width: 180, height: 203 };
const PANEL_TITLE_HEIGHT = 28;
const ROW_HEIGHT = 25;
const ROW_TOP = PANEL.y + PANEL_TITLE_HEIGHT - 2;
// the rule under the title, and the end caps just below it (the border's 26 argument in client script 991)
const RULE_Y = 6;
const RULE_CAP_Y = 8;
const RADIO = { x: 5, y: 4, size: 17 };
const LABEL = { x: 25, width: 150 };
const ROW_HOVER_ALPHA = 1 - 225 / 255;
// the tooltip's box and text width, with its transparency out of 255 and its edge colors (client script 2623)
const TOOLTIP = { x: 5, width: 180, textWidth: 177, alpha: 1 - 42 / 255, inside: "#2e2b23", outside: "#726451" };
const TOOLTIP_FLIP_Y = 130;
const LINE_HEIGHT = 13;
const NO_SPELLS = "No spells match your selected filters.";

/** What the spellbook tab depends on this frame. */
export interface SpellbookFrame {
  readonly owner: BookOwner;
  /** The alchemy spell selected to cast on an item, if any. */
  readonly selected: AlchSpell | null;
  readonly pointer: Point | null;
}

/** The filters of the healer, who has the explorer's ring, and of everyone else. */
export interface SpellFilterSets {
  readonly healer: SpellFilters;
  readonly others: SpellFilters;
}

/** The magic tab (interface 218): the standard spellbook, and its filter panel. */
export class SpellbookTab {
  private filtersOpen = false;

  constructor(
    private readonly filterSets: SpellFilterSets,
    private readonly buttonFont: Pick<BitmapFont, "width">,
  ) {}

  /** Returns the options under the point, which is in the view. */
  optionsAt(content: Point, point: Point, owner: BookOwner): MenuOption[] {
    const at = { x: point.x - content.x, y: point.y - content.y };
    return (
      this.buttonOption(at) ??
      (this.filtersOpen ? this.rowOption(at, owner.hasRing) : spellOption(this.placed(owner), at)) ??
      []
    );
  }

  draw(canvas: GuiCanvas, content: Point, frame: SpellbookFrame): void {
    const pointer = frame.pointer && { x: frame.pointer.x - content.x, y: frame.pointer.y - content.y };
    if (this.filtersOpen) {
      this.drawPanel(canvas, content, pointer, this.filtersOf(frame.owner.hasRing));
    } else {
      this.drawSpells(canvas, content, frame, pointer);
    }
    this.drawButton(canvas, content, pointer);
  }

  private filtersOf(hasRing: boolean): SpellFilters {
    return hasRing ? this.filterSets.healer : this.filterSets.others;
  }

  private placed(owner: BookOwner): PlacedSpell[] {
    const filters = this.filtersOf(owner.hasRing);
    return placeSpells((filter) => filters.isOn(filter), owner);
  }

  private buttonOption(at: Point): MenuOption[] | null {
    return within(this.buttonBox(), at)
      ? [
          {
            action: BUTTON_TEXT,
            target: null,
            command: null,
            act: () => {
              this.filtersOpen = !this.filtersOpen;
            },
          },
        ]
      : null;
  }

  // the text's width plus padding, centered in the tab (client script 2611)
  private buttonBox(): Rect {
    const width = this.buttonFont.width(BUTTON_TEXT) + BUTTON_PADDING;
    return { x: Math.floor((TAB_WIDTH - width) / 2), y: BUTTON_ROW.y, width, height: BUTTON_ROW.height };
  }

  private rowOption(at: Point, hasRing: boolean): MenuOption[] | null {
    const filter = SPELL_FILTERS[rowAt(at)];
    const filters = this.filtersOf(hasRing);
    return filter === undefined
      ? null
      : [{ action: "Change", target: null, command: null, act: () => filters.toggle(filter.name) }];
  }

  private drawSpells(canvas: GuiCanvas, content: Point, frame: SpellbookFrame, pointer: Point | null): void {
    const spells = this.placed(frame.owner);
    if (spells.length === 0) {
      drawCentered(canvas, NO_SPELLS, { ...SPELL_AREA, x: content.x + SPELL_AREA.x, y: content.y + SPELL_AREA.y });
    }
    const selected = frame.selected === null ? null : ALCH_SPELLS[frame.selected];
    spells.forEach((placed) => drawSpell(canvas, content, placed, placed.spell.name === selected));
    const hovered = pointer && spells.find((placed) => within(placed, pointer));
    if (hovered) {
      drawTooltip(canvas, content, hovered);
    }
  }

  private drawPanel(
    { ctx, assets, view }: GuiCanvas,
    content: Point,
    pointer: Point | null,
    filters: SpellFilters,
  ): void {
    const canvas = { ctx, assets, view };
    const sprite = (id: number) => assets.sprites.get(id)!;
    const panel = { ...PANEL, x: content.x + PANEL.x, y: content.y + PANEL.y };
    fillTiled(ctx, sprite(SPRITES.panelBackground), panel);
    drawPanelBorder(canvas, panel);
    drawCentered(canvas, "Spell Filters", { ...panel, height: PANEL_TITLE_HEIGHT }, assets.fonts.bold12);
    SPELL_FILTERS.forEach(({ name, label }, i) => {
      const top = content.y + ROW_TOP + i * ROW_HEIGHT;
      if (pointer !== null && rowAt(pointer) === i) {
        ctx.globalAlpha = ROW_HOVER_ALPHA;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(panel.x, top, panel.width, ROW_HEIGHT);
        ctx.globalAlpha = 1;
      }
      const radio = filters.isOn(name) ? SPRITES.radioOn : SPRITES.radioOff;
      ctx.drawImage(sprite(radio), panel.x + RADIO.x, top + RADIO.y, RADIO.size, RADIO.size);
      drawLabel(canvas, label, { x: panel.x + LABEL.x, y: top });
    });
  }

  private drawButton({ ctx, assets }: GuiCanvas, content: Point, pointer: Point | null): void {
    const box = this.buttonBox();
    const hovered = pointer !== null && within(box, pointer);
    const pieces = this.filtersOpen ? FILTER_BUTTON_SPRITES.on : FILTER_BUTTON_SPRITES.off;
    drawNineSlice(ctx, (i) => assets.sprites.get(pieces + i)!, { ...box, x: content.x + box.x, y: content.y + box.y });
    const font = assets.fonts.plain11;
    const x = content.x + box.x + Math.floor((box.width - font.width(BUTTON_TEXT)) / 2);
    const y = content.y + box.y + Math.floor((box.height + font.ascent) / 2);
    font.draw(ctx, [{ text: BUTTON_TEXT, color: hovered ? HOVERED_TEXT : ORANGE }], { x, y });
  }
}

function rowAt({ x, y }: Point): number {
  const inPanel = x >= PANEL.x && x < PANEL.x + PANEL.width;
  const row = Math.floor((y - ROW_TOP) / ROW_HEIGHT);
  return inPanel && y >= ROW_TOP && row < SPELL_FILTERS.length ? row : -1;
}

function spellOption(spells: readonly PlacedSpell[], at: Point): MenuOption[] | null {
  const placed = spells.find((spell) => within(spell, at));
  if (placed === undefined) {
    return null;
  }
  const { spell, lit } = placed;
  const target = { name: spell.name, kind: "spell" } as const;
  const selects = lit && isAlchemy(spell);
  const selectSpell: AlchSpell = spell.name === ALCH_SPELLS.low ? "low" : "high";
  return [{ action: "Cast", target, command: null, ...(selects ? { selectSpell } : {}) }];
}

function within({ x, y, width, height }: Rect, point: Point): boolean {
  return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}

function drawSpell({ ctx, assets }: GuiCanvas, content: Point, placed: PlacedSpell, selected: boolean): void {
  const { spell, lit, width } = placed;
  const { on, off, largeOn, largeOff } = spell.icons;
  const large = width > 24;
  const image = assets.sprites.get(lit ? (large ? largeOn : on) : large ? largeOff : off)!;
  const [x, y] = [content.x + placed.x, content.y + placed.y];
  if (selected) {
    ctx.drawImage(itemOutline(image, SELECTED_OUTLINE), x - 1, y - 1, width + 2, width + 2);
  }
  ctx.drawImage(image, x, y, width, width);
}

function drawTooltip(canvas: GuiCanvas, content: Point, { spell, y: spellY }: PlacedSpell): void {
  const { ctx, assets } = canvas;
  const title = wrapChatText(assets.fonts.plain12, `Level ${spell.level}: ${spell.name}`, TOOLTIP.textWidth);
  const description = wrapChatText(assets.fonts.plain11, spell.description, TOOLTIP.textWidth);
  const titleHeight = 2 + LINE_HEIGHT * title.length;
  const descriptionHeight = 2 + LINE_HEIGHT * description.length;
  const height = 2 + titleHeight + descriptionHeight + 2;
  const top = content.y + (spellY < TOOLTIP_FLIP_Y ? SPELL_AREA.height - height : 5);
  const left = content.x + TOOLTIP.x;
  ctx.globalAlpha = TOOLTIP.alpha;
  ctx.fillStyle = "#000000";
  ctx.fillRect(left, top, TOOLTIP.width, height);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = TOOLTIP.inside;
  ctx.strokeRect(left + 1.5, top + 1.5, TOOLTIP.width - 2, height - 2);
  ctx.strokeStyle = TOOLTIP.outside;
  ctx.strokeRect(left + 0.5, top + 0.5, TOOLTIP.width - 2, height - 2);
  drawLines(canvas, title, { x: left + 2, y: top + 2 }, { font: assets.fonts.plain12, color: ORANGE });
  const below = { x: left + 2, y: top + 2 + titleHeight };
  drawLines(canvas, description, below, { font: assets.fonts.plain11, color: DESCRIPTION });
}

function drawLines(
  { ctx }: GuiCanvas,
  lines: readonly string[],
  { x, y }: Point,
  { font, color }: { readonly font: GuiCanvas["assets"]["fonts"]["plain11"]; readonly color: string },
): void {
  lines.forEach((line, i) => {
    const left = x + Math.floor((TOOLTIP.textWidth - font.width(line)) / 2);
    font.draw(ctx, [{ text: line, color }], { x: left, y: y + (i + 1) * LINE_HEIGHT - 2 }, false);
  });
}

function drawCentered(
  { ctx, assets }: GuiCanvas,
  text: string,
  box: Rect,
  font: GuiCanvas["assets"]["fonts"]["plain11"] = assets.fonts.plain12,
): void {
  const lines = wrapChatText(font, text, box.width);
  const firstBaseline = box.y + Math.floor((box.height - lines.length * LINE_HEIGHT) / 2) + font.ascent;
  lines.forEach((line, i) => {
    const x = box.x + Math.floor((box.width - font.width(line)) / 2);
    font.draw(ctx, [{ text: line, color: ORANGE }], { x, y: firstBaseline + i * LINE_HEIGHT });
  });
}

function drawLabel({ ctx, assets }: GuiCanvas, label: string, { x, y }: Point): void {
  const font = assets.fonts.plain11;
  const lines = wrapChatText(font, label, LABEL.width);
  const firstBaseline = y + Math.floor((ROW_HEIGHT - lines.length * font.ascent) / 2) + font.ascent;
  lines.forEach((line, i) => {
    font.draw(ctx, chatRuns(line, ORANGE, true), { x, y: firstBaseline + i * font.ascent });
  });
}

// the panel's stone border (client script 770), which reaches past its edges, with the rule under the title
function drawPanelBorder({ ctx, assets }: GuiCanvas, panel: Rect): void {
  const { top, left, bottom, right, topLeft, topRight, bottomLeft, bottomRight, rule, ruleLeft, ruleRight } =
    FILTER_BORDER_SPRITES;
  const sprite = (id: number) => assets.sprites.get(id)!;
  const [{ x, y, width, height }, inner] = [panel, { width: panel.width - 32, height: panel.height - 32 }];
  fillTiled(ctx, sprite(top), { x: x + 16, y: y - 13, width: inner.width, height: 32 });
  fillTiled(ctx, sprite(bottom), { x: x + 16, y: y + height - 20, width: inner.width, height: 32 });
  fillTiled(ctx, sprite(left), { x: x - 14, y: y + 16, width: 32, height: inner.height });
  fillTiled(ctx, sprite(right), { x: x + width - 20, y: y + 16, width: 32, height: inner.height });
  fillTiled(ctx, sprite(rule), { x, y: y + RULE_Y, width, height: 32 });
  ctx.drawImage(sprite(ruleLeft), x, y + RULE_CAP_Y);
  ctx.drawImage(sprite(ruleRight), x + inner.width, y + RULE_CAP_Y);
  ctx.drawImage(sprite(topLeft), x, y);
  ctx.drawImage(sprite(topRight), x + inner.width, y);
  ctx.drawImage(sprite(bottomLeft), x, y + inner.height);
  ctx.drawImage(sprite(bottomRight), x + inner.width, y + inner.height);
}

// nine consecutive sprites, left to right and top to bottom, with tiled edges and center (client script 835)
function drawNineSlice(ctx: CanvasRenderingContext2D, piece: (index: number) => ImageBitmap, box: Rect): void {
  const c = BUTTON_CORNER;
  const [middleWidth, middleHeight] = [box.width - 2 * c, box.height - 2 * c];
  const [right, bottom] = [box.x + box.width - c, box.y + box.height - c];
  ctx.drawImage(piece(0), box.x, box.y);
  fillTiled(ctx, piece(1), { x: box.x + c, y: box.y, width: middleWidth, height: c });
  ctx.drawImage(piece(2), right, box.y);
  fillTiled(ctx, piece(3), { x: box.x, y: box.y + c, width: c, height: middleHeight });
  fillTiled(ctx, piece(4), { x: box.x + c, y: box.y + c, width: middleWidth, height: middleHeight });
  fillTiled(ctx, piece(5), { x: right, y: box.y + c, width: c, height: middleHeight });
  ctx.drawImage(piece(6), box.x, bottom);
  fillTiled(ctx, piece(7), { x: box.x + c, y: bottom, width: middleWidth, height: c });
  ctx.drawImage(piece(8), right, bottom);
}
