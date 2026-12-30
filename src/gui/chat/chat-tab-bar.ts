import type { Point } from "../../render/camera";
import type { MenuOption } from "../../ui/menus/menu-options";
import type { GuiCanvas, Size } from "../gui-canvas";
import { SPRITES } from "../sprites";
import { CHAT_TABS, type ChatFilter, type ChatFilters, type ChatTab } from "./chat-filters";

/** The bar of tab buttons along the chatbox's bottom. */
export const TAB_BAR: Size = { width: 519, height: 23 };
const LABELS: Record<ChatTab, string> = {
  all: "All",
  game: "Game",
  public: "Public",
  private: "Private",
  channel: "Channel",
  clan: "Clan",
  trade: "Trade",
};
// the tabs (162.4 to 162.27), and the report button against the right edge (162.31)
const TAB = { left: 3, pitch: 62, width: 56, height: 22 };
const REPORT = { right: 3, width: 79, label: "Report" };
const TAB_TEXT = "#ffffff";
const FILTER_COLORS: Record<ChatFilter, string> = {
  On: "#00ff00",
  Filtered: "#ffff00",
  Off: "#ff0000",
  Hide: "#00ffff",
};
const OPTION_COLOR = "#ffff00";

/** What the tab buttons show. */
export interface ChatTabs {
  readonly filters: ChatFilters;
  /** Whether the tab is blue for an unseen message. */
  readonly isBlue: (tab: ChatTab) => boolean;
}

/** What a tab's options do besides setting its filter. */
export interface ChatTabActions {
  readonly press: () => void;
  /** Clears the tab's history. */
  readonly clear: () => void;
}

/** Returns the chat tab whose button is under the point, if any. */
export function chatTabAt(view: Size, { x, y }: Point): ChatTab | null {
  const top = view.height - TAB_BAR.height;
  const i = CHAT_TABS.findIndex((_, i) => x >= tabLeft(i) && x < tabLeft(i) + TAB.width);
  return y >= top && y < top + TAB.height ? (CHAT_TABS[i] ?? null) : null;
}

function tabLeft(i: number): number {
  return TAB.left + i * TAB.pitch;
}

/** Returns the options of a chat tab's button. Lines about friends are left out, since the sim has no friends list. */
export function chatTabOptions(tab: ChatTab, filters: ChatFilters, { press, clear }: ChatTabActions): MenuOption[] {
  const option = (name: string, act: () => void): MenuOption => ({
    action: `${LABELS[tab]}:`,
    actionColor: OPTION_COLOR,
    target: { name, kind: "tile" },
    command: null,
    act,
  });
  const show = (name: string, filter: ChatFilter) => option(name, () => filters.setFilter(tab, filter));
  const switchTab: MenuOption = {
    action: "Switch tab",
    target: null,
    command: null,
    act: press,
  };
  const clearHistory = option("Clear history", clear);
  switch (tab) {
    case "all":
      return [switchTab];
    case "game":
      return [switchTab, show("Filter", filters.filterOf(tab) === "On" ? "Filtered" : "On")];
    case "public":
      return [switchTab, show("Show standard", "On"), show("Show none", "Off"), show("Hide", "Hide"), clearHistory];
    case "trade":
      return [switchTab, show("Show all", "On"), show("Show none", "Off")];
    default:
      return [switchTab, show("Show all", "On"), show("Show none", "Off"), clearHistory];
  }
}

/** Draws the chat's tab buttons over their bar, which an alpha of 0 hides. */
export function drawTabBar(canvas: GuiCanvas, tabs: ChatTabs, pointer: Point | null, barAlpha: number): void {
  const { ctx, assets, view } = canvas;
  const { filters, isBlue } = tabs;
  const sprite = (id: number) => assets.sprites.get(id)!;
  const top = view.height - TAB_BAR.height;
  ctx.globalAlpha = barAlpha;
  ctx.drawImage(sprite(SPRITES.chatTabBar), 0, top);
  ctx.globalAlpha = 1;
  const hovered = pointer === null ? null : chatTabAt(view, pointer);
  CHAT_TABS.forEach((tab, i) => {
    const at = { x: tabLeft(i), y: top };
    ctx.drawImage(
      sprite(buttonSprite({ open: tab === filters.open, hovered: tab === hovered, blue: isBlue(tab) })),
      at.x,
      at.y,
    );
    const filter = filters.filterOf(tab);
    const label = { text: LABELS[tab], color: TAB_TEXT };
    drawLabel(canvas, at, TAB.width, tab === "all" ? [label] : [label, { text: filter, color: FILTER_COLORS[filter] }]);
  });
  const report = { x: TAB_BAR.width - REPORT.right - REPORT.width, y: top };
  const onReport =
    pointer !== null &&
    pointer.x >= report.x &&
    pointer.x < report.x + REPORT.width &&
    pointer.y >= top &&
    pointer.y < top + TAB.height;
  ctx.drawImage(sprite(onReport ? SPRITES.reportButtonHovered : SPRITES.reportButton), report.x, report.y);
  drawLabel(canvas, report, REPORT.width, [{ text: REPORT.label, color: TAB_TEXT }]);
}

function buttonSprite({ open, hovered, blue }: Record<"open" | "hovered" | "blue", boolean>): number {
  if (open) {
    return hovered ? SPRITES.chatTabSelectedHovered : SPRITES.chatTabSelected;
  }
  if (hovered) {
    return SPRITES.chatTabHovered;
  }
  return blue ? SPRITES.chatTabAlert : SPRITES.chatTab;
}

// a button's lines centered on it in the small font, each a line's height apart
function drawLabel(
  { ctx, assets }: GuiCanvas,
  { x, y }: Point,
  width: number,
  lines: readonly { readonly text: string; readonly color: string }[],
): void {
  const font = assets.fonts.plain11;
  const lineHeight = font.ascent;
  const firstBaseline = y + Math.floor((TAB.height - lineHeight * lines.length) / 2) + font.ascent;
  lines.forEach((line, i) => {
    const left = x + Math.floor((width - font.width(line.text)) / 2);
    font.draw(ctx, [line], { x: left, y: firstBaseline + i * lineHeight });
  });
}
