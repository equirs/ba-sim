import type { Point } from "../../render/camera";
import type { EmoteName } from "../../sim/commands/emotes";
import type { MenuOption } from "../../ui/menus/menu-options";
import { EMOTES } from "./emote-list";
import type { GuiCanvas } from "../gui-canvas";
import { drawGray, UNSUPPORTED_ALPHA } from "../unsupported";
import { drawScrollbar } from "../scrollbar";
import { SCROLLBAR_SPRITES } from "../sprites";

// the emotes tab (interface 216), in pixels from the tab's content: a list (216.1) of 48 pixel icons in 4 columns, and
// a scrollbar (216.4) right of it
const LIST = { x: 2, y: 0, width: 171, height: 261 };
const ICON = { size: 48, pitchX: Math.floor(LIST.width / 4), pitchY: 49, top: 6, columns: 4 };
const SCROLLBAR = { x: 173, y: 0, height: 261 };
const SCROLL_HEIGHT = iconTop(EMOTES.length - 1) + ICON.size;
// pixels the list scrolls a wheel notch
const WHEEL_STEP = 45;

// the emotes the sim plays, by their names in the tab
const PLAYED: Readonly<Partial<Record<string, EmoteName>>> = {
  "Skill Cape": "skill-cape",
  "Uri transform": "uri-transform",
  "Zombie Hand": "zombie-hand",
};
const STYLE = { parts: SCROLLBAR_SPRITES.solid, partAlpha: 1, arrowAlpha: 1 };

/** Returns the emote the sim plays for the tab's name, if it plays it. */
export function playedEmote(name: string): EmoteName | undefined {
  return PLAYED[name];
}

export function playsEmote(name: string): boolean {
  return playedEmote(name) !== undefined;
}

/** Draws the emotes tab at the content's top-left, scrolled down by `scrollY` pixels. */
export function drawEmotesTab(canvas: GuiCanvas, content: Point, scrollY: number): void {
  const { ctx, assets } = canvas;
  const left = content.x + LIST.x;
  const top = content.y + LIST.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, LIST.width, LIST.height);
  ctx.clip();
  EMOTES.forEach((emote, i) => {
    const supported = playsEmote(emote.name);
    const icon = assets.sprites.get(emote.sprite)!;
    const [x, y] = [left + iconLeft(i), top + iconTop(i) - scrollY];
    ctx.globalAlpha = supported ? 1 : UNSUPPORTED_ALPHA;
    if (supported) {
      ctx.drawImage(icon, x, y);
    } else {
      drawGray(ctx, icon, x, y);
    }
  });
  ctx.restore();
  const place = { x: content.x + SCROLLBAR.x, y: content.y + SCROLLBAR.y, height: SCROLLBAR.height };
  drawScrollbar(canvas, STYLE, { ...place, scrollHeight: SCROLL_HEIGHT, position: scrollY / maxScroll() });
}

/** Returns the index of the emote under the point, if any. */
export function emoteAt(content: Point, point: Point, scrollY: number): number | null {
  const x = point.x - content.x - LIST.x;
  const y = point.y - content.y - LIST.y;
  if (x < 0 || y < 0 || x >= LIST.width || y >= LIST.height) {
    return null;
  }
  // each icon's box is a column wide, from its top to the next row
  const column = Math.floor(x / ICON.pitchX);
  const row = Math.floor((y + scrollY - ICON.top) / ICON.pitchY);
  const index = row * ICON.columns + column;
  const inIcon = y + scrollY - iconTop(index) < ICON.size;
  return column < ICON.columns && row >= 0 && index < EMOTES.length && inIcon ? index : null;
}

/** Returns the scroll after wheel notches, kept within the list. */
export function scrollEmotes(scrollY: number, notches: number): number {
  return Math.min(Math.max(scrollY + notches * WHEEL_STEP, 0), maxScroll());
}

/** Returns the center of the emote's icon at the scroll, or null when the icon isn't wholly in view. */
export function emoteCenter(content: Point, index: number, scrollY: number): Point | null {
  const y = iconTop(index) - scrollY;
  if (y < 0 || y + ICON.size > LIST.height) {
    return null;
  }
  const half = ICON.size / 2;
  return { x: content.x + LIST.x + iconLeft(index) + half, y: content.y + LIST.y + y + half };
}

/** Where the Emotes plugin's scroll puts its emote in the list. */
export type EmoteScrollMode = "top" | "middle" | "bottom";

/** Returns the scroll that shows the emote as the Emotes plugin places it, kept within the list. */
export function scrollToEmote(index: number, mode: EmoteScrollMode): number {
  const top = iconTop(index);
  const scroll = {
    top: top - ICON.top,
    middle: top + Math.floor(ICON.size / 2) - Math.floor(LIST.height / 2),
    bottom: top + ICON.size - LIST.height,
  }[mode];
  return Math.min(Math.max(scroll, 0), maxScroll());
}

/** Returns whether the point is over the list or its scrollbar, which take the wheel. */
export function inEmotesTab(content: Point, point: Point): boolean {
  const x = point.x - content.x;
  const y = point.y - content.y;
  return x >= LIST.x && x < SCROLLBAR.x + 16 && y >= 0 && y < LIST.height;
}

function iconLeft(index: number): number {
  return (index % ICON.columns) * ICON.pitchX;
}

function iconTop(index: number): number {
  return Math.floor(index / ICON.columns) * ICON.pitchY + ICON.top;
}

function maxScroll(): number {
  return SCROLL_HEIGHT - LIST.height;
}

/** Returns the emote's options, which only the emotes the sim plays have. */
export function emoteOptions(index: number): MenuOption[] {
  const { name } = EMOTES[index]!;
  const emote = playedEmote(name);
  return emote === undefined
    ? []
    : [{ action: "Perform", target: { name, kind: "item" }, command: { type: "emote", emote } }];
}
