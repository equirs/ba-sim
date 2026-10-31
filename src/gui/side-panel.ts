import type { Point } from "../render/camera";
import { PALETTE } from "../render/palette";
import type { ItemKind } from "../sim/items";
import { drawEmotesTab } from "./emotes-tab";
import type { GuiCanvas, Size } from "./gui-canvas";
import { itemOutline } from "./item-outline";
import { SPRITES, TAB_ICONS } from "./sprites";

// the side panel of the client's resizable classic layout (interface 161), in the bottom-right corner; pieces are in
// pixels from the panel's top-left
const PANEL: Size = { width: 241, height: 335 };
const BACKGROUND = { x: 20, y: 27, width: 200, height: 281 };
const PILLARS = [
  { sprite: SPRITES.pillarLeft, x: 2, y: 37 },
  { sprite: SPRITES.pillarRight, x: 212, y: 37 },
] as const;
const TAB_ROWS = [
  { bar: SPRITES.tabBarTop, y: 0, icons: TAB_ICONS.top },
  { bar: SPRITES.tabBarBottom, y: 298, icons: TAB_ICONS.bottom },
] as const;
const TAB_X = [4, 38, 71, 104, 137, 170, 204];
const TAB = { width: 33, height: 36 };
/** The tabs the sim has, by their row and place in it: the inventory fourth on top, and the emotes sixth below. */
const TABS = { inventory: { row: 0, place: 3 }, emotes: { row: 1, place: 5 } } as const;
export type SideTab = keyof typeof TABS;
// the open tab's 190 by 261 content
const CONTENT = { x: 25, y: 37 };
// the inventory's 4 by 7 slots inside the content
const SLOTS = { x: 25 + 16, y: 37 + 8, width: 36, height: 32, pitchX: 42, pitchY: 36, columns: 4, rows: 7 };
// the client draws an item at half opacity from when it is pressed until it is let go
const HELD_ALPHA = 0.5;
// the transparent side panel's background, at the transparency client script 907 gives it (of 255)
const TRANSPARENT_BACKGROUND = { sprite: SPRITES.transparentPanelBackground, alpha: 1 - 150 / 255 };

/** The side panel as it draws this frame. */
export interface SidePanelFrame {
  readonly tab: SideTab;
  /** How far down the emotes tab is scrolled, in pixels. */
  readonly emoteScroll: number;
  readonly slots: readonly (ItemKind | null)[];
  /** The item held down with the mouse and how far it has been dragged from its slot. */
  readonly held: { readonly slot: number; readonly offset: Point } | null;
  /** The kind of item to outline, if any. */
  readonly highlighted: ItemKind | null;
  /** Whether the background lets the game show through, as with the client's transparent side panel. */
  readonly transparent: boolean;
}

/** Returns the side panel's top-left in a view of the given size. */
export function panelOrigin(view: Size): Point {
  return { x: view.width - PANEL.width, y: view.height - PANEL.height };
}

export function inSidePanel(view: Size, point: Point): boolean {
  const origin = panelOrigin(view);
  return point.x >= origin.x && point.y >= origin.y;
}

/** Returns the open tab's content's top-left. */
export function contentOrigin(view: Size): Point {
  const origin = panelOrigin(view);
  return { x: origin.x + CONTENT.x, y: origin.y + CONTENT.y };
}

/** Returns the tab whose icon is under the point, if any. */
export function tabAt(view: Size, point: Point): SideTab | null {
  const origin = panelOrigin(view);
  const under = (Object.keys(TABS) as SideTab[]).find((tab) => {
    const { row, place } = TABS[tab];
    const x = point.x - origin.x - TAB_X[place]!;
    const y = point.y - origin.y - TAB_ROWS[row].y;
    return x >= 0 && y >= 0 && x < TAB.width && y < TAB.height;
  });
  return under ?? null;
}

/** Returns the inventory slot under the point, if any. */
export function slotAt(view: Size, point: Point): number | null {
  const origin = panelOrigin(view);
  const x = point.x - origin.x - SLOTS.x;
  const y = point.y - origin.y - SLOTS.y;
  const [column, row] = [Math.floor(x / SLOTS.pitchX), Math.floor(y / SLOTS.pitchY)];
  const inSlot = x - column * SLOTS.pitchX < SLOTS.width && y - row * SLOTS.pitchY < SLOTS.height;
  if (x < 0 || y < 0 || column >= SLOTS.columns || row >= SLOTS.rows || !inSlot) {
    return null;
  }
  return row * SLOTS.columns + column;
}

/** Draws the side panel with the open tab. */
export function drawSidePanel(canvas: GuiCanvas, frame: SidePanelFrame): void {
  const { ctx, assets, view } = canvas;
  const { tab, emoteScroll, transparent } = frame;
  const { x, y } = panelOrigin(view);
  const sprite = (id: number) => assets.sprites.get(id)!;
  const background = transparent ? TRANSPARENT_BACKGROUND : { sprite: SPRITES.panelBackground, alpha: 1 };
  ctx.fillStyle = ctx.createPattern(sprite(background.sprite), "repeat")!;
  ctx.save();
  ctx.globalAlpha = background.alpha;
  ctx.translate(x + BACKGROUND.x, y + BACKGROUND.y);
  ctx.fillRect(0, 0, BACKGROUND.width, BACKGROUND.height);
  ctx.restore();
  PILLARS.forEach((pillar) => ctx.drawImage(sprite(pillar.sprite), x + pillar.x, y + pillar.y));
  TAB_ROWS.forEach((row, r) => {
    ctx.drawImage(sprite(row.bar), x, y + row.y);
    if (TABS[tab].row === r) {
      drawClipped(ctx, sprite(SPRITES.selectedTab), x + TAB_X[TABS[tab].place]!, y + row.y);
    }
    row.icons.forEach((icon, i) => ctx.drawImage(sprite(icon), x + TAB_X[i]!, y + row.y));
  });
  if (tab === "emotes") {
    drawEmotesTab(canvas, contentOrigin(view), emoteScroll);
  } else {
    drawInventory(canvas, frame);
  }
}

function drawInventory({ ctx, assets, view }: GuiCanvas, { slots, held, highlighted }: SidePanelFrame): void {
  const { x, y } = panelOrigin(view);
  const drawItem = (item: ItemKind, at: Point) => {
    const image = assets.items[item];
    if (item === highlighted) {
      ctx.drawImage(itemOutline(image, PALETTE.goodFood), at.x - 1, at.y - 1);
    }
    ctx.drawImage(image, at.x, at.y);
  };
  slots.forEach((item, slot) => {
    if (item !== null && slot !== held?.slot) {
      drawItem(item, slotCorner(x, y, slot));
    }
  });
  const heldItem = held === null ? null : slots[held.slot];
  if (held !== null && heldItem !== null && heldItem !== undefined) {
    const corner = slotCorner(x, y, held.slot);
    ctx.globalAlpha = HELD_ALPHA;
    drawItem(heldItem, { x: corner.x + held.offset.x, y: corner.y + held.offset.y });
    ctx.globalAlpha = 1;
  }
}

function slotCorner(panelX: number, panelY: number, slot: number): Point {
  const column = slot % SLOTS.columns;
  const row = Math.floor(slot / SLOTS.columns);
  return { x: panelX + SLOTS.x + column * SLOTS.pitchX, y: panelY + SLOTS.y + row * SLOTS.pitchY };
}

// the selected tab's stone fills the tab's box, which is narrower than the sprite
function drawClipped(ctx: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number): void {
  ctx.drawImage(image, 0, 0, TAB.width, TAB.height, x, y, TAB.width, TAB.height);
}
