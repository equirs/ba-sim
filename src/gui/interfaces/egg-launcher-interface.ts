import type { Point } from "../../render/camera";
import type { Command } from "../../sim/commands/commands";
import { EGG_COLORS, type EggColor } from "../../sim/cannon/cannon";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { MenuOption } from "../../ui/menus/menu-options";
import { chatModalOrigin } from "../chat/chatbox";
import {
  CLOSE_BUTTON,
  COUNT_SIZE,
  EMPTY_TEXT,
  HOVERED_TEXT_COLOR,
  LABEL_SIZE,
  LAUNCHER_COLUMNS,
  TEXT_COLOR,
  type LauncherColumn,
  type LauncherLine,
} from "./egg-launcher-layout";
import type { GuiCanvas, Size } from "../gui-canvas";
import { SPRITES } from "../sprites";

// widget op targets carry no color tags, so they show in the menu's plain white
const TARGET_COLOR = "#ffffff";

/**
 * Draws the egg launcher's menu (interface 495) in the chatbox. An empty hopper shows a line of text in place of the
 * columns. Every column shows in every wave, the queen's too.
 */
export function drawLauncherInterface(canvas: GuiCanvas, game: Game, viewer: Player, pointer: Point | null): void {
  const { ctx, assets, view } = canvas;
  const origin = chatModalOrigin(view);
  const local = pointer === null ? null : { x: pointer.x - origin.x, y: pointer.y - origin.y };
  if (hopperEmpty(game, viewer)) {
    const font = assets.fonts.quill8;
    const x = origin.x + Math.trunc((EMPTY_TEXT.width - font.width(EMPTY_TEXT.text)) / 2);
    const y = font.middleBaseline(origin.y, EMPTY_TEXT.height);
    font.draw(ctx, [{ text: EMPTY_TEXT.text, color: EMPTY_TEXT.color }], { x, y }, false);
  } else {
    for (const column of LAUNCHER_COLUMNS) {
      drawColumn(canvas, origin, (egg) => game.cannon.countSeenBy(viewer, egg, game.ticks), column);
    }
    const font = assets.fonts.bold12;
    for (const { label } of LAUNCHER_COLUMNS.flatMap(({ lines }) => lines)) {
      const color = within(local, label.at, LABEL_SIZE) ? HOVERED_TEXT_COLOR : TEXT_COLOR;
      const y = font.middleBaseline(origin.y + label.at.y, LABEL_SIZE.height);
      font.draw(ctx, [{ text: label.text, color }], { x: origin.x + label.at.x, y });
    }
  }
  const close = within(local, CLOSE_BUTTON.at, CLOSE_BUTTON) ? SPRITES.closeButtonHovered : SPRITES.closeButton;
  ctx.drawImage(assets.sprites.get(close)!, origin.x + CLOSE_BUTTON.at.x, origin.y + CLOSE_BUTTON.at.y);
}

/** Returns the menu's options under a point in the view. */
export function launcherOptions(game: Game, viewer: Player, view: Size, point: Point): MenuOption[] {
  const origin = chatModalOrigin(view);
  const local = { x: point.x - origin.x, y: point.y - origin.y };
  if (within(local, CLOSE_BUTTON.at, CLOSE_BUTTON)) {
    return [{ action: "Close", target: null, command: { type: "close-launcher" } }];
  }
  if (hopperEmpty(game, viewer)) {
    return [];
  }
  for (const column of LAUNCHER_COLUMNS) {
    const line = column.lines.find(({ label }) => within(local, label.at, LABEL_SIZE));
    if (line !== undefined) {
      const target = { name: column.target, kind: "item", color: TARGET_COLOR } as const;
      return [{ action: line.action, target, command: fireCommand(column, line) }];
    }
  }
  return [];
}

// the model widgets in the client's order, each egg with its count over it
function drawColumn(
  { ctx, assets }: GuiCanvas,
  origin: Point,
  count: (egg: EggColor) => number,
  { portrait, lines }: LauncherColumn,
): void {
  const layer = (name: string) => ctx.drawImage(assets.widgets.get(`495-${name}`)!, origin.x, origin.y);
  const font = assets.fonts.bold12;
  layer(portrait);
  for (const { egg, model, countAt } of lines) {
    layer(model);
    const text = String(egg === "omega" ? 0 : count(egg));
    const x = origin.x + countAt.x + Math.trunc((COUNT_SIZE.width - font.width(text)) / 2);
    const y = font.middleBaseline(origin.y + countAt.y, COUNT_SIZE.height);
    font.draw(ctx, [{ text, color: TEXT_COLOR }], { x, y });
  }
}

// the sim has no queen or omega eggs, so those lines do nothing
function fireCommand({ at }: LauncherColumn, { egg }: LauncherLine): Command | null {
  if (at === "queen" || egg === "omega") {
    return null;
  }
  return { type: "fire", egg, at };
}

function hopperEmpty({ cannon, ticks }: Game, viewer: Player): boolean {
  return EGG_COLORS.every((color) => cannon.countSeenBy(viewer, color, ticks) === 0);
}

function within(point: Point | null, at: Point, size: { readonly width: number; readonly height: number }): boolean {
  return (
    point !== null && point.x >= at.x && point.x < at.x + size.width && point.y >= at.y && point.y < at.y + size.height
  );
}
