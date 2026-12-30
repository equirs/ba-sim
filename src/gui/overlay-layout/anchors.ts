import type { Point } from "../../render/camera";
import type { ClientLayout } from "../../render/view";
import { CHATBOX } from "../chat/chatbox";
import { TAB_BAR } from "../chat/chat-tab-bar";
import type { Size } from "../gui-canvas";
import type { Rect } from "../tabs/side-panel-layout";
import { viewportSize } from "../viewport";

/** The edge or middle of the canvas, HUD container or chatbox that an overlay's position counts from. */
export type OriginX =
  "left" | "center" | "right" | "hud-left" | "hud-center" | "hud-right" | "chat-left" | "chat-right";
export type OriginY = "top" | "center" | "bottom" | "hud-top" | "hud-bottom" | "chat-top";

/** What positions count from: the canvas, the HUD container and the chat container. */
export interface Anchors {
  readonly canvas: Size;
  readonly hud: Rect;
  readonly chat: Rect;
}

/**
 * Returns the anchors of the layout. The HUD container (164.15) matches the viewport container in the modern layout,
 * and is assumed to in the classic one. A collapsed chatbox leaves only its tab bar.
 */
export function anchorsOf(canvas: Size, layout: ClientLayout, chatCollapsed = false): Anchors {
  const chat = chatCollapsed ? TAB_BAR : CHATBOX;
  return {
    canvas,
    hud: { x: 0, y: 0, ...viewportSize(canvas, layout) },
    chat: { x: 0, y: canvas.height - chat.height, ...chat },
  };
}

/** Returns the canvas point of a position counted from the origins. */
export function toAbsolute(p: Point, originX: OriginX, originY: OriginY, anchors: Anchors): Point {
  return { x: originXOf(originX, anchors) + p.x, y: originYOf(originY, anchors) + p.y };
}

/** Returns a canvas point counted from the origins instead. */
export function toOrigin(p: Point, originX: OriginX, originY: OriginY, anchors: Anchors): Point {
  return { x: p.x - originXOf(originX, anchors), y: p.y - originYOf(originY, anchors) };
}

/** Returns the canvas edges or middles nearest a dragged overlay's center, as RuneLite's automatic origins do. */
export function autoOrigins({ x, y, width, height }: Rect, canvas: Size): { originX: OriginX; originY: OriginY } {
  const centerX = x + Math.trunc(width / 2);
  const centerY = y + Math.trunc(height / 2);
  let originX: OriginX = "left";
  if (centerX > canvas.width * 0.55) {
    originX = "right";
  } else if (centerX >= canvas.width * 0.45) {
    originX = "center";
  }
  let originY: OriginY = "top";
  if (centerY > canvas.height * 0.55) {
    originY = "bottom";
  } else if (centerY > canvas.height * 0.45) {
    originY = "center";
  }
  return { originX, originY };
}

/** Returns the top-left that keeps a box of the size on the canvas, or at its top-left when it doesn't fit. */
export function clampToCanvas({ x, y }: Point, size: Size, canvas: Size): Point {
  return {
    x: Math.min(Math.max(x, 0), Math.max(0, canvas.width - size.width)),
    y: Math.min(Math.max(y, 0), Math.max(0, canvas.height - size.height)),
  };
}

function originXOf(origin: OriginX, { canvas, hud, chat }: Anchors): number {
  switch (origin) {
    case "left":
      return 0;
    case "right":
      return canvas.width;
    case "center":
      return Math.trunc(canvas.width / 2);
    case "hud-left":
      return hud.x;
    case "hud-center":
      return hud.x + Math.trunc(hud.width / 2);
    case "hud-right":
      return hud.x + hud.width;
    case "chat-left":
      return chat.x;
    case "chat-right":
      return chat.x + chat.width;
  }
}

function originYOf(origin: OriginY, { canvas, hud, chat }: Anchors): number {
  switch (origin) {
    case "top":
      return 0;
    case "bottom":
      return canvas.height;
    case "center":
      return Math.trunc(canvas.height / 2);
    case "hud-top":
      return hud.y;
    case "hud-bottom":
      return hud.y + hud.height;
    case "chat-top":
      return chat.y;
  }
}
