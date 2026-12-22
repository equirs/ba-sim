import type { MenuOption } from "../../ui/menus/menu-options";
import type { AttackStyle } from "../../sim/wave/calls";
import type { Point } from "../../render/camera";
import { PALETTE } from "../../render/palette";
import type { ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import { drawCombatTab } from "./combat-tab";
import { drawAccountTab } from "./account-tab";
import { drawEquipmentTab } from "./equipment-tab";
import type { FixedGear } from "./fixed-gear";
import { drawQuantity } from "../item-quantity";
import { itemIcon } from "../gui-assets";
import { drawEmotesTab } from "./emotes-tab";
import { fillTiled, type GuiCanvas } from "../gui-canvas";
import { itemOutline } from "../item-outline";
import { drawItemTag, type InventoryTagsView } from "../overlays/inventory-tags";
import type { PrayerFrame, PrayerTab } from "./prayer-tab";
import type { Rect, SidePanelLayout, SideTab } from "./side-panel-layout";
import type { SpellbookFrame, SpellbookTab } from "./spellbook-tab";
import { BUILT_TAB_ICONS, SPRITES } from "../sprites";
import type { TextRun } from "../../render/text-run";

/** The open tab's size, under its top-left (`SidePanelLayout.content`). */
export const TAB_CONTENT_SIZE = { width: 190, height: 261 } as const;
// the inventory's 4 by 7 slots inside the open tab's content
const SLOTS = { x: 16, y: 8, width: 36, height: 32, pitchX: 42, pitchY: 36, columns: 4, rows: 7 };
// the baseline of text over an item, as RuneLite's item overlays (e.g. Item Charges) place it
const BAG_TEXT = { x: -1, y: 15 };
// the client draws an item at half opacity from when it is pressed until it is let go
const HELD_ALPHA = 0.5;
// the transparent side panel's background, at the transparency client script 907 gives it (of 255)
const PLAIN_OUTLINE = "#15120e";
const TRANSPARENT_BACKGROUND = { sprite: SPRITES.transparentPanelBackground, alpha: 1 - 150 / 255 };

/** The side panel as it draws this frame. */
export interface SidePanelFrame {
  /** The open tab, or null when the panel is closed. */
  readonly tab: SideTab | null;
  /** How far down the emotes tab is scrolled, in pixels. */
  readonly emoteScroll: number;
  readonly slots: readonly (ItemKind | null)[];
  /** Returns how many the slot's stack holds. */
  readonly quantityAt: (slot: number) => number;
  /** The player whose worn equipment and combat options the tabs show. */
  readonly player: Player;
  readonly fixedGear: FixedGear;
  /** The item held down with the mouse and how far it has been dragged from its slot. */
  readonly held: { readonly slot: number; readonly offset: Point } | null;
  /** The counts drawn over the collection bag's icon, empty for none. */
  readonly bagEggs: readonly TextRun[];
  /** The kind of item to outline in the inventory and worn equipment, if any, other than in the selected slot. */
  readonly highlighted: ItemKind | null;
  /** The Inventory Tags plugin's tags and settings, or null while it's off. */
  readonly tags: InventoryTagsView | null;
  /** The attack style whose combat tab text is highlighted, if any. */
  readonly calledStyle: AttackStyle | null;
  /** The combat tab's lit style button, which a click lights at once though the game applies it on the next tick. */
  readonly attackStyle: number;
  /** The slot of the item selected to use on something, which draws with the client's white outline. */
  readonly selected: number | null;
  /** Whether the background lets the game show through, as with the client's transparent side panel. */
  readonly transparent: boolean;
  readonly spellbook: SpellbookTab;
  readonly spellbookFrame: SpellbookFrame;
  readonly prayer: PrayerTab;
  readonly prayerFrame: PrayerFrame;
}

/** Returns whether the side panel covers the point, where a closed tab leaves only the tab bars. */
export function inSidePanel({ panel, covered }: SidePanelLayout, point: Point, tabOpen: boolean): boolean {
  return [...covered, ...(tabOpen ? [panel] : [])].some(
    ({ x, y, width, height }) => point.x >= x && point.y >= y && point.x < x + width && point.y < y + height,
  );
}

// the client's transparency for a button that can't be used (150 of 256, e.g. client script 2614), which greys the
// icons of tabs the sim doesn't have, and the modern layout's logout button
const DISABLED_ICON_ALPHA = (256 - 150) / 256;

// each tab stone's options, as action logs and widget dumps show them. Script 907 names the combat tab and adds the
// prayer and spellbook filtering
// options, which say Disable while filtering is on, as it is by default
const TAB_OPTIONS: Readonly<Record<SideTab, readonly string[]>> = {
  combat: ["Combat Options"],
  inventory: ["Inventory"],
  equipment: ["Worn Equipment"],
  prayer: ["Prayer", "Disable prayer filtering"],
  spellbook: ["Magic", "Disable spell filtering"],
  account: ["Account Management"],
  emotes: ["Emotes"],
};

/** Returns a tab stone's options, the first of which presses it. The others do nothing in the sim. */
export function tabStoneOptions(tab: SideTab, press: () => void): MenuOption[] {
  return TAB_OPTIONS[tab].map((action, i) => ({
    action,
    target: null,
    command: null,
    ...(i === 0 ? { act: press } : {}),
  }));
}

/** Returns the tab whose stone is under the point, if any. */
export function tabAt({ tabs }: SidePanelLayout, point: Point): SideTab | null {
  const under = (Object.keys(tabs) as SideTab[]).find((tab) => {
    const { x, y, width, height } = tabs[tab];
    return point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
  });
  return under ?? null;
}

/** Returns the inventory slot under the point, if any. */
export function slotAt({ content }: SidePanelLayout, point: Point): number | null {
  const x = point.x - content.x - SLOTS.x;
  const y = point.y - content.y - SLOTS.y;
  const [column, row] = [Math.floor(x / SLOTS.pitchX), Math.floor(y / SLOTS.pitchY)];
  const inSlot = x - column * SLOTS.pitchX < SLOTS.width && y - row * SLOTS.pitchY < SLOTS.height;
  if (x < 0 || y < 0 || column >= SLOTS.columns || row >= SLOTS.rows || !inSlot) {
    return null;
  }
  return row * SLOTS.columns + column;
}

// the open tab's background, which the plain art spreads over the whole panel in place of the client's stone frame
function drawBackground(
  { ctx, assets }: GuiCanvas,
  layout: SidePanelLayout,
  tab: SideTab | null,
  transparent: boolean,
) {
  if (tab === null) {
    return;
  }
  const background = transparent ? TRANSPARENT_BACKGROUND : { sprite: SPRITES.panelBackground, alpha: 1 };
  const area = assets.kind === "plain" ? layout.panel : layout.background;
  fillTiled(ctx, assets.sprites.get(background.sprite)!, area, background.alpha);
}

// the plain art's thin outline around the open tab's panel
function outlinePlainPanel({ ctx, assets }: GuiCanvas, layout: SidePanelLayout, tab: SideTab | null): void {
  if (tab === null || assets.kind !== "plain") {
    return;
  }
  const { x, y, width, height } = layout.panel;
  ctx.strokeStyle = PLAIN_OUTLINE;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

/** Draws the side panel with the open tab. */
export function drawSidePanel(canvas: GuiCanvas, layout: SidePanelLayout, frame: SidePanelFrame): void {
  const { ctx, assets } = canvas;
  const { tab, emoteScroll, transparent } = frame;
  const sprite = (id: number) => assets.sprites.get(id)!;
  drawBackground(canvas, layout, tab, transparent);
  layout.frame.forEach((piece) => {
    ctx.globalAlpha = piece.sprite === SPRITES.logoutButton ? DISABLED_ICON_ALPHA : 1;
    ctx.drawImage(sprite(piece.sprite), piece.x, piece.y);
  });
  ctx.globalAlpha = 1;
  if (tab !== null) {
    drawClipped(ctx, sprite(layout.tabs[tab].selected), layout.tabs[tab]);
  }
  outlinePlainPanel(canvas, layout, tab);
  layout.icons.forEach((icon) => {
    ctx.globalAlpha = BUILT_TAB_ICONS.has(icon.sprite) ? 1 : DISABLED_ICON_ALPHA;
    ctx.drawImage(sprite(icon.sprite), icon.x, icon.y);
  });
  ctx.globalAlpha = 1;
  if (tab === null) {
    return;
  }
  if (tab === "emotes") {
    drawEmotesTab(canvas, layout.content, emoteScroll);
  } else if (tab === "spellbook") {
    frame.spellbook.draw(canvas, layout.content, frame.spellbookFrame);
  } else if (tab === "prayer") {
    frame.prayer.draw(canvas, layout.content, frame.prayerFrame);
  } else if (tab === "equipment") {
    const shown = { equipment: frame.player.equipment, fixed: frame.fixedGear };
    drawEquipmentTab(canvas, layout.content, shown, frame);
  } else if (tab === "combat") {
    drawCombatTab(canvas, layout.content, frame.player, frame);
  } else if (tab === "account") {
    drawAccountTab(canvas, layout.content);
  } else {
    drawInventory(canvas, layout.content, frame);
  }
  layout.border.forEach((piece) => fillTiled(ctx, sprite(piece.sprite), piece));
}

function drawInventory(canvas: GuiCanvas, content: Point, frame: SidePanelFrame): void {
  const { ctx, assets } = canvas;
  const { slots, held, highlighted, selected, quantityAt, bagEggs, tags } = frame;
  const drawItem = (item: ItemKind, at: Point, slot: number) => {
    const image = itemIcon(assets, item, quantityAt(slot), slot === selected);
    if (item === highlighted && slot !== selected) {
      ctx.drawImage(itemOutline(image, PALETTE.goodFood), at.x - 1, at.y - 1);
    }
    ctx.drawImage(image, at.x, at.y);
    drawQuantity(canvas, quantityAt(slot), at);
    if (item === "collection-bag") {
      assets.fonts.plain11.draw(ctx, bagEggs, { x: at.x + BAG_TEXT.x, y: at.y + BAG_TEXT.y });
    }
    if (tags !== null) {
      drawItemTag(ctx, { item, image, at }, tags);
    }
  };
  slots.forEach((item, slot) => {
    if (item !== null && slot !== held?.slot) {
      drawItem(item, slotCorner(content, slot), slot);
    }
  });
  const heldItem = held === null ? null : slots[held.slot];
  if (held !== null && heldItem !== null && heldItem !== undefined) {
    const corner = slotCorner(content, held.slot);
    ctx.globalAlpha = HELD_ALPHA;
    drawItem(heldItem, { x: corner.x + held.offset.x, y: corner.y + held.offset.y }, held.slot);
    ctx.globalAlpha = 1;
  }
}

/** Returns an inventory slot's bounds. */
export function slotBounds({ content }: SidePanelLayout, slot: number): Rect {
  return { ...slotCorner(content, slot), width: SLOTS.width, height: SLOTS.height };
}

/** Returns the center of an inventory slot. */
export function slotCenter({ content }: SidePanelLayout, slot: number): Point {
  const corner = slotCorner(content, slot);
  return { x: corner.x + SLOTS.width / 2, y: corner.y + SLOTS.height / 2 };
}

function slotCorner(content: Point, slot: number): Point {
  const column = slot % SLOTS.columns;
  const row = Math.floor(slot / SLOTS.columns);
  return { x: content.x + SLOTS.x + column * SLOTS.pitchX, y: content.y + SLOTS.y + row * SLOTS.pitchY };
}

// the selected tab's stone fills its box, which can be narrower than the sprite
function drawClipped(ctx: CanvasRenderingContext2D, image: ImageBitmap, { x, y, width, height }: Rect): void {
  ctx.drawImage(image, 0, 0, width, height, x, y, width, height);
}
