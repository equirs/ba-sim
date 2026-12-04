import type { Point } from "../render/camera";
import type { DisplayOptions } from "../render/view";
import type { GuiCanvas } from "./gui-canvas";
import type { GuiFrame } from "./gui-frame";
import type { MainModal } from "./interfaces/main-modal-layouts";
import { drawMainModal, mainModalOf } from "./interfaces/main-modals";
import { drawOverheadChat } from "./chat/overhead-chat";
import { drawNpcOverheads, drawPlayerOverheads, drawPoisonInfo } from "./overlays/overheads";

/**
 * Draws what the client draws with the game view, under its other interfaces, then the modal over the game view.
 * Returns the modal drawn.
 */
export function drawGameViewLayer(
  canvas: GuiCanvas,
  frame: GuiFrame,
  display: DisplayOptions,
  pointer: Point | null,
): MainModal | null {
  const { game, player, progress, npcAnchors } = frame;
  drawNpcOverheads(canvas, npcAnchors, { ticks: game.ticks + progress, viewer: player });
  drawPlayerOverheads(canvas, frame.playerAnchors, { ticks: game.ticks + progress, viewer: player });
  drawPoisonInfo(canvas, npcAnchors, { npcOrder: game.npcOrder(player), ticks: game.ticks, options: display });
  drawOverheadChat(canvas, frame.playerAnchors, {
    messages: game.messages,
    viewer: player,
    ticks: game.ticks + progress,
  });
  const modal = mainModalOf(game, player);
  if (modal !== null) {
    drawMainModal(canvas, modal, display.clientLayout, pointer);
  }
  return modal;
}
