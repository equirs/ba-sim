import type { Point } from "../../render/camera";
import type { MenuOption } from "../../ui/menus/menu-options";
import { chatRuns, wrapChatText } from "../chat/chat-text";
import { chatModalOrigin } from "../chat/chatbox";
import type { GuiCanvas, Size } from "../gui-canvas";

/** A dialog in the chatbox's modal slot: a message box (229), or an item box (193) beside the item's widget image. */
export interface DialogBox {
  readonly text: string;
  /** The item box's widget image, e.g. "193-1-item-27513". */
  readonly image?: string;
}

interface Area extends Point, Size {}

interface BoxLayout {
  /** Where the box draws from the chatbox's modal slot. */
  readonly offset: Point;
  readonly text: Area;
  /** The continue line's top, which runs as wide as the text. */
  readonly continueTop: number;
}

// the text areas from the widget dumps (229.3 and 193.2), and the offsets and continue lines measured against the
// user's screenshots of 2026-11-19, since 229 nests in offset containers and 193's continue line is a script's child
const LAYOUTS: Readonly<Record<"message" | "item", BoxLayout>> = {
  message: { offset: { x: 0, y: 0 }, text: { x: 0, y: 0, width: 479, height: 80 }, continueTop: 81 },
  item: { offset: { x: 1, y: 1 }, text: { x: 96, y: 9, width: 380, height: 69 }, continueTop: 76 },
};
const CONTINUE_HEIGHT = 17;
const LINE_HEIGHT = 16;
const TEXT_COLOR = "#000000";
const CONTINUE = { text: "Click here to continue", color: "#0000ff", hovered: "#ffffff" };

/** Draws the dialog in the chatbox, with its continue line lit under the pointer. */
export function drawDialogBox(canvas: GuiCanvas, box: DialogBox, pointer: Point | null): void {
  const { ctx, assets, view } = canvas;
  const origin = boxOrigin(box, view);
  const font = assets.fonts.quill8;
  const area = layoutOf(box).text;
  if (box.image !== undefined) {
    ctx.drawImage(assets.widgets.get(box.image)!, origin.x, origin.y);
  }
  const lines = box.text.split("<br>").flatMap((part) => wrapChatText(font, part, area.width));
  const first = font.middleBaseline(origin.y + area.y, area.height - LINE_HEIGHT * (lines.length - 1));
  lines.forEach((line, i) => {
    const runs = chatRuns(line, TEXT_COLOR, false);
    const x = origin.x + area.x + Math.trunc((area.width - font.width(runs.map(({ text }) => text).join(""))) / 2);
    font.draw(ctx, runs, { x, y: first + i * LINE_HEIGHT }, false);
  });
  const line = continueLine(box, origin);
  const color = pointer !== null && within(line, pointer) ? CONTINUE.hovered : CONTINUE.color;
  const x = line.x + Math.trunc((line.width - font.width(CONTINUE.text)) / 2);
  font.draw(ctx, [{ text: CONTINUE.text, color }], { x, y: font.middleBaseline(line.y, line.height) }, false);
}

/** Returns the dialog's Continue option on its continue line, which closes it. */
export function dialogBoxOptions(view: Size, box: DialogBox, point: Point): MenuOption[] {
  return within(continueLine(box, boxOrigin(box, view)), point)
    ? [{ action: "Continue", target: null, command: { type: "close-interface" } }]
    : [];
}

function layoutOf(box: DialogBox): BoxLayout {
  return LAYOUTS[box.image === undefined ? "message" : "item"];
}

function boxOrigin(box: DialogBox, view: Size): Point {
  const slot = chatModalOrigin(view);
  const { offset } = layoutOf(box);
  return { x: slot.x + offset.x, y: slot.y + offset.y };
}

function continueLine(box: DialogBox, origin: Point): Area {
  const { text, continueTop } = layoutOf(box);
  return { x: origin.x + text.x, y: origin.y + continueTop, width: text.width, height: CONTINUE_HEIGHT };
}

function within(area: Area, point: Point): boolean {
  return point.x >= area.x && point.x < area.x + area.width && point.y >= area.y && point.y < area.y + area.height;
}
