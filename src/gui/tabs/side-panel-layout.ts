import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import type { Size } from "../gui-canvas";
import { MODERN_BOTTOM_TAB_ICONS, PANEL_BORDER_SPRITES, SPRITES, TAB_ICONS } from "../sprites";

export interface Rect extends Point, Size {}

/** A sprite at a point in the view. */
export interface PlacedSprite extends Point {
  readonly sprite: number;
}

/** A sprite repeated over an area of the view. */
export interface TiledSprite extends Rect {
  readonly sprite: number;
}

/** The tabs the sim has, by their row and place in it: combat first to magic last on top, then Account Management third and the emotes sixth below. */
const TABS = {
  combat: { row: 0, place: 0 },
  inventory: { row: 0, place: 3 },
  equipment: { row: 0, place: 4 },
  prayer: { row: 0, place: 5 },
  spellbook: { row: 0, place: 6 },
  account: { row: 1, place: 2 },
  emotes: { row: 1, place: 5 },
} as const;
export type SideTab = keyof typeof TABS;

/** A tab's stone: the area that takes the tab's clicks, and the sprite it shows while the tab is open. */
export interface TabStone extends Rect {
  readonly selected: number;
}

/** Where one of the client's layouts puts the side panel in a view. */
export interface SidePanelLayout {
  /** The area that keeps clicks from reaching the game view while a tab is open. */
  readonly panel: Rect;
  /** The area the panel's background tiles over. */
  readonly background: Rect;
  /** The open tab's top-left. */
  readonly content: Point;
  /** The sprites framing the open tab, which tile over their areas. */
  readonly border: readonly TiledSprite[];
  /** The tab bars and other fixed sprites, in drawing order. */
  readonly frame: readonly PlacedSprite[];
  readonly icons: readonly PlacedSprite[];
  readonly tabs: Readonly<Record<SideTab, TabStone>>;
  /** The areas that keep clicks from reaching the game view with or without a tab open. */
  readonly covered: readonly Rect[];
  /** Whether clicking the open tab closes it. */
  readonly tabsClose: boolean;
}

export const TAB_SIZE: Size = { width: 33, height: 36 };

// interface 161, in pixels from the panel's top-left
const CLASSIC = {
  panel: { width: 241, height: 335 },
  background: { x: 20, y: 27, width: 200, height: 281 },
  content: { x: 25, y: 37 },
  pillars: [
    { sprite: SPRITES.pillarLeft, x: 2, y: 37 },
    { sprite: SPRITES.pillarRight, x: 212, y: 37 },
  ],
  rows: [
    { bar: SPRITES.tabBarTop, y: 0, icons: TAB_ICONS.top },
    { bar: SPRITES.tabBarBottom, y: 298, icons: TAB_ICONS.bottom },
  ],
  // each row's stones (e.g. 161.59 to 161.65) and icons (161.66 to 161.72). The end stones are wider and light with
  // their own sprites
  stoneX: [0, 38, 71, 104, 137, 170, 203],
  iconX: [4, 38, 71, 104, 137, 170, 204],
  endStoneWidth: 38,
  selected: [
    { first: SPRITES.selectedTopLeftTab, middle: SPRITES.selectedTab, last: SPRITES.selectedTopRightTab },
    { first: SPRITES.selectedBottomLeftTab, middle: SPRITES.selectedTab, last: SPRITES.selectedBottomRightTab },
  ],
} as const;

/** The width of the modern layout's logout button, in the view's top right corner. */
export const LOGOUT_WIDTH = 26;

// interface 164
const MODERN = {
  // the background centered in the panel (164.70)
  backgroundInset: 1,
  row: { width: 231, stones: 7 },
  logout: { sprite: SPRITES.logoutButton, right: 2, y: 2, width: LOGOUT_WIDTH, height: 23 },
  // the chatbox's width and the two rows' width together
  oneRowMinWidth: 519 + 429,
} as const;

export type PanelBorder = keyof typeof PANEL_BORDER_SPRITES;

/**
 * The modern panel's size and border styles, with the content centered. An edge's sprite holds its visible pixels
 * partway across its frame, so its offsets from the panel's near and far sides put them against the panel's rim.
 */
const BORDER_STYLES = {
  stone: {
    panel: { width: 204, height: 275 },
    contentInset: 7,
    corner: { width: 32, height: 32 },
    edge: { size: 32, near: 13, far: 12 },
  },
  steel: {
    panel: { width: 202, height: 273 },
    contentInset: 6,
    corner: { width: 25, height: 30 },
    edge: { size: 36, near: 15, far: 15 },
  },
} as const;

/** Returns where the layout puts the side panel in a view of the given size, with the border only modern draws. */
export function sidePanelLayout(layout: ClientLayout, view: Size, border: PanelBorder): SidePanelLayout {
  return layout === "modern" ? modernLayout(view, border) : classicLayout(view);
}

function classicLayout(view: Size): SidePanelLayout {
  const { panel, background, content, pillars, rows, stoneX, iconX, endStoneWidth, selected } = CLASSIC;
  const x = view.width - panel.width;
  const y = view.height - panel.height;
  const shift = <T extends Point>(at: T): T => ({ ...at, x: at.x + x, y: at.y + y });
  return {
    panel: { x, y, ...panel },
    background: shift(background),
    content: shift(content),
    border: [],
    frame: [...pillars.map(shift), ...rows.map((row) => shift({ sprite: row.bar, x: 0, y: row.y }))],
    icons: rows.flatMap((row) => row.icons.map((sprite, i) => shift({ sprite, x: iconX[i]!, y: row.y }))),
    tabs: tabStones((row, place) => {
      const [first, last] = [place === 0, place === stoneX.length - 1];
      const sprites = selected[row];
      return shift({
        x: stoneX[place]!,
        y: rows[row].y,
        width: first || last ? endStoneWidth : TAB_SIZE.width,
        height: TAB_SIZE.height,
        selected: first ? sprites.first : last ? sprites.last : sprites.middle,
      });
    }),
    covered: [],
    tabsClose: false,
  };
}

// the rows join into one along the bottom when the view is wide enough, and stack under the panel when it isn't. The
// joined rows share a stone, where the bottom row has no icon.
function modernLayout(view: Size, border: PanelBorder): SidePanelLayout {
  const { row, logout, backgroundInset, oneRowMinWidth } = MODERN;
  const { panel, contentInset } = BORDER_STYLES[border];
  const oneRow = view.width >= oneRowMinWidth;
  const rowHeight = TAB_SIZE.height;
  const rightRow = { x: view.width - row.width, y: view.height - rowHeight };
  const topRow = oneRow
    ? { x: rightRow.x - row.width + TAB_SIZE.width, y: rightRow.y }
    : { ...rightRow, y: rightRow.y - rowHeight };
  const panelAt = { x: view.width - panel.width, y: topRow.y - panel.height };
  const logoutAt = { x: view.width - logout.right - logout.width, y: logout.y };
  const rows = [
    { at: topRow, icons: TAB_ICONS.top },
    { at: rightRow, icons: MODERN_BOTTOM_TAB_ICONS },
  ] as const;
  const stones = [rightRow, topRow].flatMap((at) =>
    Array.from({ length: row.stones }, (_, i) => ({
      sprite: SPRITES.modernTabStone,
      x: at.x + i * TAB_SIZE.width,
      y: at.y,
    })),
  );
  return {
    panel: { ...panelAt, ...panel },
    background: {
      x: panelAt.x + backgroundInset,
      y: panelAt.y + backgroundInset,
      width: panel.width - 2 * backgroundInset,
      height: panel.height - 2 * backgroundInset,
    },
    content: { x: panelAt.x + contentInset, y: panelAt.y + contentInset },
    border: borderPieces({ ...panelAt, ...panel }, border),
    frame: [...stones, { sprite: logout.sprite, ...logoutAt }],
    icons: rows.flatMap(({ at, icons }) =>
      icons.flatMap((sprite, i) => (sprite === null ? [] : [{ sprite, x: at.x + i * TAB_SIZE.width, y: at.y }])),
    ),
    tabs: tabStones((r, place) => ({
      x: rows[r].at.x + place * TAB_SIZE.width,
      y: rows[r].at.y,
      ...TAB_SIZE,
      selected: SPRITES.modernSelectedTab,
    })),
    covered: [
      { ...topRow, width: row.width, height: rowHeight },
      { ...rightRow, width: row.width, height: rowHeight },
      { ...logoutAt, width: logout.width, height: logout.height },
    ],
    tabsClose: true,
  };
}

// the corners, and the edges tiled between them
function borderPieces({ x, y, width, height }: Rect, border: PanelBorder): TiledSprite[] {
  const { corner, edge } = BORDER_STYLES[border];
  const sprites = PANEL_BORDER_SPRITES[border];
  const [right, bottom] = [x + width - corner.width, y + height - corner.height];
  const across = { x: x + corner.width, width: width - 2 * corner.width, height: edge.size };
  const down = { y: y + corner.height, width: edge.size, height: height - 2 * corner.height };
  return [
    { sprite: sprites.topLeft, x, y, ...corner },
    { sprite: sprites.topRight, x: right, y, ...corner },
    { sprite: sprites.bottomLeft, x, y: bottom, ...corner },
    { sprite: sprites.bottomRight, x: right, y: bottom, ...corner },
    { sprite: sprites.top, y: y - edge.near, ...across },
    { sprite: sprites.bottom, y: y + height - edge.size + edge.far, ...across },
    { sprite: sprites.left, x: x - edge.near, ...down },
    { sprite: sprites.right, x: x + width - edge.size + edge.far, ...down },
  ];
}

function tabStones(stone: (row: 0 | 1, place: number) => TabStone): Record<SideTab, TabStone> {
  const at = (tab: SideTab) => stone(TABS[tab].row, TABS[tab].place);
  return {
    combat: at("combat"),
    inventory: at("inventory"),
    equipment: at("equipment"),
    prayer: at("prayer"),
    spellbook: at("spellbook"),
    account: at("account"),
    emotes: at("emotes"),
  };
}
