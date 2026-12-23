import type { Point } from "../../render/camera";
import type { Command } from "../../sim/commands/commands";
import type { MenuOption } from "../../ui/menus/menu-options";
import { chatRuns, wrapChatText } from "../chat/chat-text";
import { chatModalOrigin } from "../chat/chatbox";
import type { GuiCanvas, Size } from "../gui-canvas";

/**
 * A dialog in the chatbox's modal slot: a message box (229), an item box (193) beside the item's widget image, or a
 * player's chat (217) under their name, whose chat head isn't drawn.
 */
export interface DialogBox {
  readonly text: string;
  /** The item box's widget image, e.g. "193-1-item-27513". */
  readonly image?: string;
  /** The name of the player who says the line. */
  readonly speaker?: string;
  /** The click its continue line sends, which closes it unless given. */
  readonly continues?: Command;
}

interface Area extends Point, Size {}

interface BoxLayout {
  /** Where the box draws from the chatbox's modal slot. */
  readonly offset: Point;
  readonly text: Area;
  /** The continue line's top, which runs as wide as the text. */
  readonly continueTop: number;
}

// the text areas from the widget dumps (229.3, 193.2 and 217.6), and the offsets and continue lines measured against
// the user's screenshots of 2026-11-19, since 229 nests in offset containers and 193's continue line is a script's
// child. 217's offset comes from its centered containers, unchecked
const LAYOUTS: Readonly<Record<"message" | "item" | "player", BoxLayout>> = {
  message: { offset: { x: 0, y: 0 }, text: { x: 0, y: 0, width: 479, height: 80 }, continueTop: 81 },
  item: { offset: { x: 1, y: 1 }, text: { x: 96, y: 9, width: 380, height: 69 }, continueTop: 76 },
  player: { offset: { x: 0, y: 1 }, text: { x: 5, y: 16, width: 380, height: 67 }, continueTop: 80 },
};
// the speaker's name over a player's chat (217.4)
const SPEAKER = { top: 0, height: 17, color: "#800000" };
const CONTINUE_HEIGHT = 17;
const LINE_HEIGHT = 16;
const TEXT_COLOR = "#000000";
const CONTINUE = { text: "Click here to continue", color: "#0000ff", hovered: "#ffffff" };
/** The text a line changes to from its click until the server responds. */
export const WAITING_TEXT = "Please wait...";

/** Draws the dialog in the chatbox, with its continue line lit under the pointer and waiting once clicked. */
export function drawDialogBox(
  canvas: GuiCanvas,
  box: DialogBox,
  pointer: Point | null,
  clicks: readonly Command[],
): void {
  const { ctx, assets, view } = canvas;
  const origin = boxOrigin(box, view);
  const font = assets.fonts.quill8;
  const area = layoutOf(box).text;
  if (box.image !== undefined) {
    ctx.drawImage(assets.widgets.get(box.image)!, origin.x, origin.y);
  }
  if (box.speaker !== undefined) {
    const x = origin.x + area.x + Math.trunc((area.width - font.width(box.speaker)) / 2);
    const y = font.middleBaseline(origin.y + SPEAKER.top, SPEAKER.height);
    font.draw(ctx, [{ text: box.speaker, color: SPEAKER.color }], { x, y }, false);
  }
  const lines = box.text.split("<br>").flatMap((part) => wrapChatText(font, part, area.width));
  const first = font.middleBaseline(origin.y + area.y, area.height - LINE_HEIGHT * (lines.length - 1));
  lines.forEach((line, i) => {
    const runs = chatRuns(line, TEXT_COLOR, false);
    const x = origin.x + area.x + Math.trunc((area.width - font.width(runs.map(({ text }) => text).join(""))) / 2);
    font.draw(ctx, runs, { x, y: first + i * LINE_HEIGHT }, false);
  });
  const line = continueLine(box, origin);
  const waiting = continued(box, clicks);
  const text = waiting ? WAITING_TEXT : CONTINUE.text;
  // an item box's script turns the waiting text white (objbox_listener)
  const lit = (waiting && box.image !== undefined) || (pointer !== null && within(line, pointer));
  const color = lit ? CONTINUE.hovered : CONTINUE.color;
  const x = line.x + Math.trunc((line.width - font.width(text)) / 2);
  font.draw(ctx, [{ text, color }], { x, y: font.middleBaseline(line.y, line.height) }, false);
}

/** Returns the dialog's Continue option on its continue line, which sends the box's own click or closes it. */
export function dialogBoxOptions(view: Size, box: DialogBox, point: Point): MenuOption[] {
  return within(continueLine(box, boxOrigin(box, view)), point)
    ? [{ action: "Continue", target: null, command: continueCommand(box) }]
    : [];
}

function continueCommand(box: DialogBox): Command {
  return box.continues ?? { type: "close-interface" };
}

// Escape closes the box without a click on its line
function continued(box: DialogBox, clicks: readonly Command[]): boolean {
  const { type } = continueCommand(box);
  return clicks.some((click) => click.type === type && !(click.type === "close-interface" && click.escape === true));
}

function layoutOf(box: DialogBox): BoxLayout {
  return LAYOUTS[box.image !== undefined ? "item" : box.speaker !== undefined ? "player" : "message"];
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
