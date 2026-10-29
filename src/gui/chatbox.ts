import type { Point } from "../render/camera";
import type { GameMessage } from "../sim/game";
import type { TextRun } from "./bitmap-font";
import type { GuiCanvas, Size } from "./gui-canvas";
import { SCROLLBAR_SPRITES, SPRITES } from "./sprites";

// the chatbox of the resizable classic layout (161.96, holding interface 162) against the bottom-left corner: the chat
// above a bar of tab buttons
const CHATBOX: Size = { width: 519, height: 165 };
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
const THUMB_END = 5;

/** How the chat draws with and without the transparent chatbox setting, from client scripts 84 and 923. */
const STYLES = {
  solid: { text: "#000000", input: "#0000ff", shadow: false, scrollbar: SCROLLBAR_SPRITES.solid, partAlpha: 1, arrowAlpha: 1 },
  transparent: {
    text: "#ffffff",
    input: "#9070ff",
    shadow: true,
    scrollbar: SCROLLBAR_SPRITES.transparent,
    partAlpha: opacity(235),
    arrowAlpha: opacity(180),
  },
} as const;
type Style = (typeof STYLES)[keyof typeof STYLES];
const SOLID_DIVIDER = "#807660";
// the transparent chat darkens toward its bottom in strips, and fades its white lines out to the right
const STRIPS = 20;
const STRIP_TRANS = { top: 253, bottom: 193 };
const LINE_TRANS = { left: 200, right: 253 };

/** What the chatbox shows this frame. */
export interface ChatboxFrame {
  readonly messages: readonly GameMessage[];
  /** The name on the input line. */
  readonly name: string;
  readonly pointer: Point | null;
  readonly transparent: boolean;
  readonly scrollbarLeft: boolean;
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
    point.x >= x && point.x < x + SCROLLBAR.width && point.y >= top + SCROLLBAR.y && point.y < top + SCROLLBAR.y + SCROLLBAR.height;
  return !clickThrough || point.y >= view.height - TAB_BAR_HEIGHT || onScrollbar;
}

/** Draws the chatbox with the All tab open: the game's messages, newest at the bottom, and the player's input line. */
export function drawChatbox(canvas: GuiCanvas, { messages, name, pointer, transparent, scrollbarLeft }: ChatboxFrame): void {
  const { ctx, assets, view } = canvas;
  const top = view.height - CHATBOX.height;
  const style = transparent ? STYLES.transparent : STYLES.solid;
  const { linesX, scrollbarX } = side(scrollbarLeft);
  if (transparent) {
    drawTransparentBackground(ctx, top);
  } else {
    ctx.drawImage(assets.sprites.get(SPRITES.chatBackground)!, 0, top);
    fill(ctx, SOLID_DIVIDER, [FRAME.x, top + DIVIDER_Y, FRAME.width, 1]);
  }
  const font = assets.fonts.plain12;
  const shown = Math.floor(SCROLLBAR.height / LINES.height);
  messages.slice(-shown).reverse().forEach((message, i) => {
    const lineTop = top + LINES.bottom - (i + 1) * LINES.height;
    font.draw(ctx, [{ text: message.text, color: style.text }], { x: linesX, y: lineTop + font.ascent }, style.shadow);
  });
  const input: TextRun[] = [
    { text: `${name}: `, color: style.text },
    { text: "*", color: style.input },
  ];
  font.draw(ctx, input, { x: FRAME.x, y: top + LINES.bottom + font.ascent }, style.shadow);
  drawScrollbar(canvas, { x: scrollbarX, top, style, scrollHeight: Math.max(messages.length, shown) * LINES.height });
  drawTabBar(canvas, view.height - TAB_BAR_HEIGHT, pointer);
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

// the scrollbar scrolled to the bottom: arrows at the ends, and a thumb with rounded ends sized to the part shown
function drawScrollbar({ ctx, assets }: GuiCanvas, { x, top, style, scrollHeight }: { x: number; top: number; style: Style; scrollHeight: number }): void {
  const sprite = (id: number) => assets.sprites.get(id)!;
  const parts = style.scrollbar;
  const { width, height } = SCROLLBAR;
  const y = top + SCROLLBAR.y;
  const track = height - 2 * width;
  const thumb = Math.max(2 * THUMB_END, Math.floor((height * track) / scrollHeight));
  const thumbY = y + width + track - thumb;
  ctx.globalAlpha = style.partAlpha;
  tileDown(ctx, sprite(parts.track), x, [y + width, y + width + track]);
  tileDown(ctx, sprite(parts.thumbMiddle), x, [thumbY + THUMB_END, thumbY + thumb - THUMB_END]);
  ctx.drawImage(sprite(parts.thumbTop), x, thumbY);
  ctx.drawImage(sprite(parts.thumbBottom), x, thumbY + thumb - THUMB_END);
  ctx.globalAlpha = style.arrowAlpha;
  ctx.drawImage(sprite(parts.up), x, y);
  ctx.drawImage(sprite(parts.down), x, y + height - width);
  ctx.globalAlpha = 1;
}

// repeats a sprite down from one y to another, cutting the last copy short
function tileDown(ctx: CanvasRenderingContext2D, sprite: ImageBitmap, x: number, [from, to]: readonly [number, number]): void {
  for (let y = from; y < to; y += sprite.height) {
    const height = Math.min(sprite.height, to - y);
    ctx.drawImage(sprite, 0, 0, sprite.width, height, x, y, sprite.width, height);
  }
}

function drawTabBar({ ctx, assets }: GuiCanvas, top: number, pointer: Point | null): void {
  const sprite = (id: number) => assets.sprites.get(id)!;
  const hovered = (x: number, width: number) =>
    pointer !== null && pointer.x >= x && pointer.x < x + width && pointer.y >= top && pointer.y < top + TAB.height;
  ctx.drawImage(sprite(SPRITES.chatTabBar), 0, top);
  TABS.forEach(({ label, state }, i) => {
    const x = TAB.left + i * TAB.pitch;
    const selected = i === 0;
    const hover = hovered(x, TAB.width);
    const button = selected ? (hover ? SPRITES.chatTabSelectedHovered : SPRITES.chatTabSelected) : hover ? SPRITES.chatTabHovered : SPRITES.chatTab;
    ctx.drawImage(sprite(button), x, top);
    drawTabLabel({ ctx, assets }, { x, y: top }, TAB.width, state === null ? [label] : [label, state]);
  });
  const reportX = CHATBOX.width - REPORT.right - REPORT.width;
  ctx.drawImage(sprite(hovered(reportX, REPORT.width) ? SPRITES.reportButtonHovered : SPRITES.reportButton), reportX, top);
  drawTabLabel({ ctx, assets }, { x: reportX, y: top }, REPORT.width, [REPORT.label]);
}

// a button's lines centered on it in the small font, the first white and a second green, each a line's height apart
function drawTabLabel({ ctx, assets }: Pick<GuiCanvas, "ctx" | "assets">, { x, y }: Point, width: number, lines: readonly string[]): void {
  const font = assets.fonts.plain11;
  const lineHeight = font.ascent;
  const firstBaseline = y + Math.floor((TAB.height - lineHeight * lines.length) / 2) + font.ascent;
  lines.forEach((line, i) => {
    const color = i === 0 ? TAB_TEXT : TAB_STATE;
    const left = x + Math.floor((width - font.width(line)) / 2);
    font.draw(ctx, [{ text: line, color }], { x: left, y: firstBaseline + i * lineHeight });
  });
}

function fill(ctx: CanvasRenderingContext2D, color: string, [x, y, width, height]: readonly [number, number, number, number]): void {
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
