import type { Point } from "../../render/camera";
import { ROCK_OPTIONS, type RockOption } from "../../sim/items/pet-rock";
import type { Command } from "../../sim/commands/commands";
import type { MenuOption } from "../../ui/menus/menu-options";
import { CHATBOX } from "../chat/chatbox";
import type { GuiCanvas, Size } from "../gui-canvas";
import { SPRITES } from "../sprites";
import { WAITING_TEXT } from "./dialog-boxes";

// interface 219's layout for 5 options, from client scripts 58 and 59 (chatbox_multi_init and _addoption). Its root
// sits at its own (20, 12) in the chatbox, not centered in the modal slot (user's screenshot, 2026-12-15)
const ROOT = { x: 20, y: 12 };
const MODAL_WIDTH = 479;
const TITLE = { text: "Select an option", top: 10, height: 20, color: "#800000" };
const DECOR = { width: 57, top: 12, minTitleWidth: 110 };
const ROWS = { top: 28, height: 16 };
const LABELS: Readonly<Record<RockOption, string>> = {
  talk: "Talk",
  stroke: "Stroke",
  feed: "Feed",
  fetch: "Fetch",
  stay: "Stay",
};
const TEXT = "#000000";
const HOVERED_TEXT = "#ffffff";

/** Draws the pet rock's options menu in the chatbox, with the option under the pointer lit and the clicked one waiting. */
export function drawRockOptions(canvas: GuiCanvas, pointer: Point | null, clicks: readonly Command[]): void {
  const { ctx, assets, view } = canvas;
  const origin = menuOrigin(view);
  const quill = assets.fonts.quill8;
  const centered = (text: string, top: number, height: number, color: string) => {
    const x = origin.x + Math.trunc((MODAL_WIDTH - quill.width(text)) / 2);
    quill.draw(ctx, [{ text, color }], { x, y: quill.middleBaseline(origin.y + top, height) }, false);
  };
  centered(TITLE.text, TITLE.top, TITLE.height, TITLE.color);
  const titleWidth = Math.max(quill.width(TITLE.text), DECOR.minTitleWidth);
  const left = Math.max(Math.trunc((MODAL_WIDTH - (titleWidth + 111)) / 2) - DECOR.width, 2);
  ctx.drawImage(assets.sprites.get(SPRITES.swordDecorLeft)!, origin.x + left, origin.y + DECOR.top);
  const right = MODAL_WIDTH - (left + DECOR.width);
  ctx.drawImage(assets.sprites.get(SPRITES.swordDecorRight)!, origin.x + right, origin.y + DECOR.top);
  const hovered = pointer === null ? null : optionAt(view, pointer);
  const picked = clicks.find((click) => click.type === "rock-option")?.option;
  ROCK_OPTIONS.forEach((option, i) => {
    const text = option === picked ? WAITING_TEXT : LABELS[option];
    centered(text, ROWS.top + i * ROWS.height, ROWS.height, option === hovered ? HOVERED_TEXT : TEXT);
  });
}

/** Returns the option's Continue line under a point in the view, which picks it. */
export function rockOptionsAt(view: Size, point: Point): MenuOption[] {
  const option = optionAt(view, point);
  return option === null ? [] : [{ action: "Continue", target: null, command: { type: "rock-option", option } }];
}

/** Returns the option a key picks: the keys 1 to 5 pick the options in order, as the client's do. */
export function rockOptionKey(key: string): RockOption | null {
  return ROCK_OPTIONS[Number(key) - 1] ?? null;
}

function optionAt(view: Size, point: Point): RockOption | null {
  const origin = menuOrigin(view);
  const x = point.x - origin.x;
  const row = Math.floor((point.y - origin.y - ROWS.top) / ROWS.height);
  return x >= 0 && x < MODAL_WIDTH && row >= 0 ? (ROCK_OPTIONS[row] ?? null) : null;
}

function menuOrigin(view: Size): Point {
  return { x: ROOT.x, y: view.height - CHATBOX.height + ROOT.y };
}
