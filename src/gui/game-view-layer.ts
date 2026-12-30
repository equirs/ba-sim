import type { Point } from "../render/camera";
import type { DisplayOptions } from "../render/view";
import type { GuiAssets } from "./gui-assets";
import { startFrame, type GuiCanvas, type Size } from "./gui-canvas";
import type { GuiFrame } from "./gui-frame";
import { drawBaWidget, type BaWidgetOptions } from "./interfaces/ba-widget";
import type { MainModal } from "./interfaces/main-modal-layouts";
import { drawMainModal, mainModalOf } from "./interfaces/main-modals";
import type { ChatFilters } from "./chat/chat-filters";
import { drawOverheadChat } from "./chat/overhead-chat";
import { drawNpcOverheads, drawPlayerOverheads, drawPoisonInfo } from "./overlays/overheads";

interface OverheadOptions extends DisplayOptions {
  readonly chatFilters: ChatFilters;
}

/** The canvas under the tutorial card, with the overheads and the role interface. */
export class GameViewLayer {
  private readonly canvas = document.createElement("canvas");
  private readonly ctx = this.canvas.getContext("2d")!;

  constructor(
    area: HTMLElement,
    private readonly assets: GuiAssets,
  ) {
    this.canvas.className = "view__gui view__gui--under-card";
    area.append(this.canvas);
  }

  draw(view: Size, frame: GuiFrame, options: OverheadOptions & BaWidgetOptions): void {
    startFrame(this.canvas, this.ctx, view);
    const canvas = { ctx: this.ctx, assets: this.assets, view };
    drawOverheads(canvas, frame, options);
    drawBaWidget(canvas, frame, options);
  }
}

// draws the hitpoints bars, poison info and chat over the heads of npcs and players
function drawOverheads(canvas: GuiCanvas, frame: GuiFrame, display: OverheadOptions): void {
  const { game, player, progress, npcAnchors } = frame;
  drawNpcOverheads(canvas, npcAnchors, { ticks: game.ticks + progress, viewer: player });
  drawPlayerOverheads(canvas, frame.playerAnchors, { ticks: game.ticks + progress, viewer: player });
  drawPoisonInfo(canvas, npcAnchors, { npcOrder: game.npcOrder(player), ticks: game.ticks, options: display });
  const chatting = [...frame.playerAnchors].filter(([other]) => display.chatFilters.showsOverhead(other, player));
  drawOverheadChat(canvas, new Map(chatting), {
    messages: game.messages,
    viewer: player,
    ticks: game.ticks + progress,
  });
}

/** Draws the modal over the game view, if one is open, and returns it. */
export function drawGameViewModal(
  canvas: GuiCanvas,
  { game, player }: GuiFrame,
  display: DisplayOptions,
  pointer: Point | null,
): MainModal | null {
  const modal = mainModalOf(game, player);
  if (modal !== null) {
    drawMainModal(canvas, modal, display.clientLayout, pointer);
  }
  return modal;
}
