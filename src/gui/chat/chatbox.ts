import type { Point } from "../../render/camera";
import { FRIENDS_CHAT } from "../../sim/wave/chat";
import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { waveStamp } from "../../sim/wave/schedule";
import { chatRuns } from "./chat-text";
import type { GuiCanvas, Size } from "../gui-canvas";
import { drawScrollbar, type ScrollbarPlace } from "../scrollbar";
import type { ChatScrollbar } from "./chat-scroll";
import { SCROLLBAR_SPRITES, SPRITES } from "../sprites";
import type { TextRun } from "../../render/text-run";

// the chatbox of the resizable classic layout (161.96, holding interface 162) against the bottom-left corner: the chat
// above a bar of tab buttons
/** The chatbox with its tab bar, against the bottom left of the view. */
export const CHATBOX: Size = { width: 519, height: 165 };
const TAB_BAR_HEIGHT = 23;
const CHAT_HEIGHT = CHATBOX.height - TAB_BAR_HEIGHT;
// the filter tabs (162.4 to 162.27), and the report button against the right edge (162.31)
const TABS = [
  { label: "All", state: null },
  { label: "Game", state: "On" },
  { label: "Public", state: "On" },
  { label: "Private", state: "On" },
  { label: "Channel", state: "On" },
  { label: "Clan", state: "On" },
  { label: "Trade", state: "On" },
] as const;
const TAB = { left: 3, pitch: 62, width: 56, height: 22 };
const REPORT = { right: 3, width: 79, label: "Report" };
const TAB_TEXT = "#ffffff";
const TAB_STATE = "#00ff00";
// the chat's frame inset from its edges (162.57), holding the message lines (162.59) and the input line (162.58)
const FRAME = { x: 7, y: 6, width: CHATBOX.width - 14, height: CHAT_HEIGHT - 12 };
const INPUT_HEIGHT = 16;
const LINES = { bottom: FRAME.y + FRAME.height - INPUT_HEIGHT, height: 14 };
const SCROLLBAR = { y: FRAME.y, width: 16, height: FRAME.height - INPUT_HEIGHT };
// the scrollbar against either side of the frame (varbit 6374, script 923), and the message lines beside it, drawn 3 in
const SIDES = {
  left: { scrollbarX: FRAME.x - 1, linesX: FRAME.x + SCROLLBAR.width - 1 + 3 },
  right: { scrollbarX: FRAME.x + FRAME.width - SCROLLBAR.width, linesX: FRAME.x + 3 },
} as const;
type Side = (typeof SIDES)[keyof typeof SIDES];
// the line above the input line, 15 pixels up from the frame's bottom (script 923)
const DIVIDER_Y = FRAME.y + FRAME.height - 16;
/** The height of the message lines' layer (162.59), which scrolls. */
export const CHAT_LINES_HEIGHT = SCROLLBAR.height;
// the lines' layer is 2 pixels taller than its lines (script rebuildchatbox)
const LINES_PADDING = 2;
/** The slot for interfaces opened in the chatbox (162.567), centered over the chat. */
export const CHAT_MODAL_SIZE = { width: 479, height: 96 } as const;

/** How the chat draws with and without the transparent chatbox setting, from client scripts 84, 923 and rebuildchatbox. */
const STYLES = {
  solid: {
    text: "#000000",
    input: "#0000ff",
    publicChat: "#0000ff",
    friendsChannel: "#0000ff",
    friendsChat: "#7f0000",
    shadow: false,
    tabBarAlpha: 1,
    scrollbar: { parts: SCROLLBAR_SPRITES.solid, partAlpha: 1, arrowAlpha: 1 },
  },
  transparent: {
    text: "#ffffff",
    input: "#9070ff",
    publicChat: "#9090ff",
    friendsChannel: "#9070ff",
    friendsChat: "#ef5050",
    shadow: true,
    tabBarAlpha: opacity(155),
    scrollbar: { parts: SCROLLBAR_SPRITES.transparent, partAlpha: opacity(235), arrowAlpha: opacity(180) },
  },
} as const;
const SOLID_DIVIDER = "#807660";
// the transparent chat darkens toward its bottom in strips, and fades its white lines out to the right
const STRIPS = 20;
const STRIP_TRANS = { top: 253, bottom: 193 };
const LINE_TRANS = { left: 200, right: 253 };

/** Returns the top-left of the slot for interfaces opened in the chatbox, e.g. the egg launcher's menu. */
export function chatModalOrigin(view: Size): Point {
  const top = view.height - CHATBOX.height;
  return { x: (CHATBOX.width - CHAT_MODAL_SIZE.width) >> 1, y: top + ((CHAT_HEIGHT - CHAT_MODAL_SIZE.height) >> 1) };
}

/** What the chatbox shows this frame. */
export interface ChatboxFrame {
  readonly messages: readonly GameMessage[];
  /** The name on the input line. */
  readonly name: string;
  /** The players' names, which their chat shows. */
  readonly names: ReadonlyMap<Player, string>;
  /** The text typed so far, which the input line shows. */
  readonly typed: string;
  readonly pointer: Point | null;
  readonly transparent: boolean;
  /** Whether each message starts with its wave time. */
  readonly messageTimes: boolean;
  readonly scrollbarLeft: boolean;
  /** How many pixels the lines are scrolled up from the bottom. */
  readonly scrolledUp: number;
  readonly scrollbar: ScrollbarPlace;
  /**
   * Whether an interface is open in the chatbox. The chat then draws solid without its messages, input line and
   * scrollbar, and takes every click (client scripts 908 and 922).
   */
  readonly modalOpen: boolean;
}

/** The chatbox settings that change which of its parts take clicks. */
export interface ChatboxClicks {
  /** Whether a transparent chatbox lets clicks on its messages through (client script 923). */
  readonly clickThrough: boolean;
  readonly scrollbarLeft: boolean;
}

/**
 * Returns whether the chatbox covers the point, so clicks there don't reach the game view. Letting clicks through only
 * keeps them on its tab bar and scrollbar.
 */
export function inChatbox(view: Size, point: Point, { clickThrough, scrollbarLeft }: ChatboxClicks): boolean {
  const top = view.height - CHATBOX.height;
  if (point.x >= CHATBOX.width || point.y < top) {
    return false;
  }
  const x = side(scrollbarLeft).scrollbarX;
  const onScrollbar =
    point.x >= x &&
    point.x < x + SCROLLBAR.width &&
    point.y >= top + SCROLLBAR.y &&
    point.y < top + SCROLLBAR.y + SCROLLBAR.height;
  return !clickThrough || point.y >= view.height - TAB_BAR_HEIGHT || onScrollbar;
}

/** Returns the chat's scrollbar against the side the setting puts it on. */
export function chatScrollbar(view: Size, scrollbarLeft: boolean): ChatScrollbar {
  const top = view.height - CHATBOX.height;
  return { x: side(scrollbarLeft).scrollbarX, y: top + SCROLLBAR.y, height: SCROLLBAR.height };
}

/** Returns the height of the lines of the messages, which the chat scrolls through. */
export function chatScrollHeight(messages: number): number {
  return messages * LINES.height + LINES_PADDING;
}

/** Returns whether the point is on the chat's message lines or its scrollbar, where the client's wheel scrolls. */
export function inChatLines(view: Size, point: Point): boolean {
  const top = view.height - CHATBOX.height;
  const { x, width } = FRAME;
  return point.x >= x && point.x < x + width && point.y >= top + FRAME.y && point.y < top + LINES.bottom;
}

/** Draws the chatbox with the All tab open: the game's messages, newest at the bottom, and the player's input line. */
export function drawChatbox(canvas: GuiCanvas, frame: ChatboxFrame): void {
  const { ctx, assets, view } = canvas;
  const top = view.height - CHATBOX.height;
  const transparent = frame.transparent && !frame.modalOpen;
  const style = transparent ? STYLES.transparent : STYLES.solid;
  if (transparent) {
    drawTransparentBackground(ctx, top);
  } else {
    ctx.drawImage(assets.sprites.get(SPRITES.chatBackground)!, 0, top);
  }
  if (!frame.modalOpen) {
    drawChat(canvas, frame, style);
  }
  drawTabBar(canvas, view.height - TAB_BAR_HEIGHT, frame.pointer, style.tabBarAlpha);
}

// the frame's messages, input line and scrollbar, with the divider over the input line on a solid chat
function drawChat(
  canvas: GuiCanvas,
  { messages, name, names, typed, messageTimes, scrollbarLeft, scrolledUp, scrollbar }: ChatboxFrame,
  style: (typeof STYLES)[keyof typeof STYLES],
): void {
  const { ctx, assets, view } = canvas;
  const top = view.height - CHATBOX.height;
  const transparent = style === STYLES.transparent;
  const { linesX } = side(scrollbarLeft);
  if (!transparent) {
    fill(ctx, SOLID_DIVIDER, [FRAME.x, top + DIVIDER_Y, FRAME.width, 1]);
  }
  const font = assets.fonts.plain12;
  const linesTop = top + SCROLLBAR.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(FRAME.x, linesTop, FRAME.width, CHAT_LINES_HEIGHT);
  ctx.clip();
  // the newest message at the bottom, and up to the first one cut off at the layer's top
  for (let i = 0; i < messages.length; i++) {
    const lineTop = top + LINES.bottom - (i + 1) * LINES.height + scrolledUp;
    if (lineTop + LINES.height <= linesTop) {
      break;
    }
    const message = messages[messages.length - 1 - i]!;
    const runs =
      message.from === undefined
        ? chatRuns(message.text, style.text, transparent)
        : playerChatRuns(message, names.get(message.from) ?? name, style);
    const timed = messageTimes ? [{ text: `${waveStamp(message.tick)} `, color: style.text }, ...runs] : runs;
    font.draw(ctx, timed, { x: linesX, y: lineTop + font.ascent }, style.shadow);
  }
  ctx.restore();
  const input: TextRun[] = [
    { text: `${name}: `, color: style.text },
    { text: `${typed}*`, color: style.input },
  ];
  font.draw(ctx, input, { x: FRAME.x, y: top + LINES.bottom + font.ascent }, style.shadow);
  drawScrollbar(canvas, style.scrollbar, scrollbar);
}

// a player's chat after their name, e.g. "Main attacker: Collector: Red eggs!" or "[Ba Sim] Healer: t"
function playerChatRuns(
  { text, channel }: GameMessage,
  name: string,
  style: (typeof STYLES)[keyof typeof STYLES],
): TextRun[] {
  if (channel === "friends") {
    return [
      { text: "[", color: style.text },
      { text: FRIENDS_CHAT, color: style.friendsChannel },
      { text: `] ${name}: `, color: style.text },
      { text, color: style.friendsChat },
    ];
  }
  return [
    { text: `${name}: `, color: style.text },
    { text, color: style.publicChat },
  ];
}

function side(scrollbarLeft: boolean): Side {
  return scrollbarLeft ? SIDES.left : SIDES.right;
}

// black strips, more opaque toward the bottom, and white lines across the top and above the input line
function drawTransparentBackground(ctx: CanvasRenderingContext2D, top: number): void {
  const strip = Math.floor(CHAT_HEIGHT / STRIPS);
  const segment = Math.floor(FRAME.width / STRIPS);
  for (let i = 0; i < STRIPS; i++) {
    const height = i === STRIPS - 1 ? CHAT_HEIGHT - strip * i : strip;
    ctx.globalAlpha = opacity(interpolate(STRIP_TRANS.top, STRIP_TRANS.bottom, i));
    fill(ctx, "#000000", [0, top + strip * i, CHATBOX.width, height]);
    ctx.globalAlpha = opacity(interpolate(LINE_TRANS.left, LINE_TRANS.right, i));
    fill(ctx, "#ffffff", [FRAME.x + segment * i, top + FRAME.y, segment, 1]);
    fill(ctx, "#ffffff", [FRAME.x + segment * i, top + DIVIDER_Y, segment, 1]);
  }
  ctx.globalAlpha = 1;
}

function drawTabBar({ ctx, assets }: GuiCanvas, top: number, pointer: Point | null, barAlpha: number): void {
  const sprite = (id: number) => assets.sprites.get(id)!;
  const hovered = (x: number, width: number) =>
    pointer !== null && pointer.x >= x && pointer.x < x + width && pointer.y >= top && pointer.y < top + TAB.height;
  ctx.globalAlpha = barAlpha;
  ctx.drawImage(sprite(SPRITES.chatTabBar), 0, top);
  ctx.globalAlpha = 1;
  TABS.forEach(({ label, state }, i) => {
    const x = TAB.left + i * TAB.pitch;
    const selected = i === 0;
    const hover = hovered(x, TAB.width);
    const button = selected
      ? hover
        ? SPRITES.chatTabSelectedHovered
        : SPRITES.chatTabSelected
      : hover
        ? SPRITES.chatTabHovered
        : SPRITES.chatTab;
    ctx.drawImage(sprite(button), x, top);
    drawTabLabel({ ctx, assets }, { x, y: top }, TAB.width, state === null ? [label] : [label, state]);
  });
  const reportX = CHATBOX.width - REPORT.right - REPORT.width;
  ctx.drawImage(
    sprite(hovered(reportX, REPORT.width) ? SPRITES.reportButtonHovered : SPRITES.reportButton),
    reportX,
    top,
  );
  drawTabLabel({ ctx, assets }, { x: reportX, y: top }, REPORT.width, [REPORT.label]);
}

// a button's lines centered on it in the small font, the first white and a second green, each a line's height apart
function drawTabLabel(
  { ctx, assets }: Pick<GuiCanvas, "ctx" | "assets">,
  { x, y }: Point,
  width: number,
  lines: readonly string[],
): void {
  const font = assets.fonts.plain11;
  const lineHeight = font.ascent;
  const firstBaseline = y + Math.floor((TAB.height - lineHeight * lines.length) / 2) + font.ascent;
  lines.forEach((line, i) => {
    const color = i === 0 ? TAB_TEXT : TAB_STATE;
    const left = x + Math.floor((width - font.width(line)) / 2);
    font.draw(ctx, [{ text: line, color }], { x: left, y: firstBaseline + i * lineHeight });
  });
}

function fill(
  ctx: CanvasRenderingContext2D,
  color: string,
  [x, y, width, height]: readonly [number, number, number, number],
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

// a widget's opacity from the client's transparency, where 0 is opaque and 255 invisible
function opacity(transparency: number): number {
  return 1 - transparency / 255;
}

// the client script's interpolate for strip i of the chat's 20, as integer math
function interpolate(first: number, last: number, i: number): number {
  return first + Math.trunc(((last - first) * i) / STRIPS);
}
